#!/usr/bin/env python3
"""Train and compare candidate models on a labelled CSV file.

The same 5 regressors and 5 classifiers as the public student-performance project
(linear/logistic regression, SVR/SVC, random forest, gradient boosting, XGBoost),
with one change in method:

- The test split is used once, for the final report. Model selection uses
  cross-validation on the training split only.
- Preprocessing sits inside each pipeline, so it is fitted inside each fold.
- Unseen categories are encoded as all zeros instead of raising an error.
- A dummy baseline is reported so that the models must beat something trivial.
- With --group-col, every row from one group (for example, one job) stays on one
  side of every split.

Example (UCI student data, dry run):
  python train.py --data data/student-mat.csv --sep ';' --target G3 --out out/uci
"""
import argparse
import json
import os
import time
from collections import OrderedDict

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import (GradientBoostingClassifier, GradientBoostingRegressor,
                              RandomForestClassifier, RandomForestRegressor)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (accuracy_score, f1_score, mean_absolute_error,
                             precision_score, r2_score, recall_score,
                             root_mean_squared_error, roc_auc_score)
from sklearn.model_selection import (GroupKFold, GroupShuffleSplit, KFold,
                                     StratifiedKFold, cross_validate, train_test_split)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC, SVR
from xgboost import XGBClassifier, XGBRegressor

SEED = 42
TEST_SIZE = 0.2
CV_FOLDS = 5


def build_preprocessor(num_cols, cat_cols):
    return ColumnTransformer([
        ('num', Pipeline([('impute', SimpleImputer(strategy='median')),
                          ('scale', StandardScaler())]), num_cols),
        ('cat', Pipeline([('impute', SimpleImputer(strategy='most_frequent')),
                          ('onehot', OneHotEncoder(handle_unknown='ignore', sparse_output=False))]), cat_cols),
    ], remainder='drop')


def regressors():
    return OrderedDict([
        ('Linear Regression', LinearRegression()),
        ('SVR (RBF)', SVR(kernel='rbf', C=1.0)),
        ('Random Forest Regressor', RandomForestRegressor(n_estimators=200, max_depth=10, random_state=SEED)),
        ('Gradient Boosting Regressor', GradientBoostingRegressor(n_estimators=200, learning_rate=0.1, random_state=SEED)),
        ('XGBoost Regressor', XGBRegressor(n_estimators=200, learning_rate=0.1, random_state=SEED, verbosity=0)),
    ])


def classifiers():
    return OrderedDict([
        ('Logistic Regression', LogisticRegression(max_iter=1000, random_state=SEED)),
        ('SVC (RBF)', SVC(kernel='rbf', random_state=SEED)),
        ('Random Forest Classifier', RandomForestClassifier(n_estimators=200, max_depth=10, random_state=SEED)),
        ('Gradient Boosting Classifier', GradientBoostingClassifier(n_estimators=200, learning_rate=0.1, random_state=SEED)),
        ('XGBoost Classifier', XGBClassifier(n_estimators=200, learning_rate=0.1, random_state=SEED,
                                             verbosity=0, eval_metric='logloss')),
    ])


def split_indices(n, y, groups, stratify):
    if groups is not None:
        tr, te = next(GroupShuffleSplit(n_splits=1, test_size=TEST_SIZE, random_state=SEED).split(np.zeros(n), y, groups))
    else:
        tr, te = train_test_split(np.arange(n), test_size=TEST_SIZE, random_state=SEED,
                                  stratify=y if stratify else None)
    return tr, te


def cv_splitter(task, groups):
    if groups is not None:
        return GroupKFold(n_splits=CV_FOLDS)
    if task == 'classification':
        return StratifiedKFold(n_splits=CV_FOLDS, shuffle=True, random_state=SEED)
    return KFold(n_splits=CV_FOLDS, shuffle=True, random_state=SEED)


def test_metrics(task, y, pipe, X):
    pred = pipe.predict(X)
    if task == 'regression':
        return {'MAE': float(mean_absolute_error(y, pred)),
                'RMSE': float(root_mean_squared_error(y, pred)),
                'R2': float(r2_score(y, pred))}
    out = {'Accuracy': float(accuracy_score(y, pred)),
           'Precision': float(precision_score(y, pred, zero_division=0)),
           'Recall': float(recall_score(y, pred, zero_division=0)),
           'F1': float(f1_score(y, pred, zero_division=0))}
    if len(np.unique(y)) == 2:
        # Ranking quality: probability where available, otherwise the SVC decision score.
        if hasattr(pipe, 'predict_proba'):
            score = pipe.predict_proba(X)[:, 1]
        elif hasattr(pipe, 'decision_function'):
            score = pipe.decision_function(X)
        else:
            score = None
        if score is not None:
            out['ROC_AUC'] = float(roc_auc_score(y, score))
    return out


def run_task(task, X, y, groups, num_cols, cat_cols, out_dir):
    tr, te = split_indices(len(X), y, groups, stratify=(task == 'classification'))
    Xtr, Xte = X.iloc[tr], X.iloc[te]
    ytr, yte = y.iloc[tr], y.iloc[te]
    gtr = groups[tr] if groups is not None else None

    if task == 'regression':
        candidates = OrderedDict([('Baseline (predict the mean)', DummyRegressor(strategy='mean'))])
        candidates.update(regressors())
        scoring = 'neg_root_mean_squared_error'
    else:
        candidates = OrderedDict([('Baseline (predict the majority class)', DummyClassifier(strategy='most_frequent'))])
        candidates.update(classifiers())
        scoring = 'f1'

    cv = cv_splitter(task, gtr)
    rows, pipes = OrderedDict(), {}
    for name, est in candidates.items():
        pipe = Pipeline([('prep', build_preprocessor(num_cols, cat_cols)), ('model', est)])
        cvres = cross_validate(pipe, Xtr, ytr, cv=cv, groups=gtr, scoring=scoring)
        cv_vals = cvres['test_score']
        if task == 'regression':
            cv_vals = -cv_vals  # report RMSE, not its negative
        t0 = time.time()
        pipe.fit(Xtr, ytr)
        fit_seconds = time.time() - t0
        rows[name] = {
            'cv_mean': float(np.mean(cv_vals)),
            'cv_std': float(np.std(cv_vals)),
            'fit_seconds': round(fit_seconds, 3),
            'test': test_metrics(task, yte, pipe, Xte),
        }
        pipes[name] = pipe

    selectable = [n for n in rows if not n.startswith('Baseline')]
    if task == 'regression':
        best = min(selectable, key=lambda n: rows[n]['cv_mean'])   # lowest CV RMSE
    else:
        best = max(selectable, key=lambda n: rows[n]['cv_mean'])   # highest CV F1

    os.makedirs(out_dir, exist_ok=True)
    joblib.dump(pipes[best], os.path.join(out_dir, f'best_{task}.joblib'))
    return {'split': {'train': int(len(tr)), 'test': int(len(te)),
                      'cv': 'group k-fold' if gtr is not None else f'{CV_FOLDS}-fold'},
            'selected_by_cv': best, 'selection_rule': 'lowest CV RMSE' if task == 'regression' else 'highest CV F1',
            'models': rows}


def print_table(task, block):
    print(f"\n== {task.upper()} ({block['split']['cv']} CV on train, test set of {block['split']['test']} rows) ==")
    table = []
    for name, r in block['models'].items():
        t = r['test']
        if task == 'regression':
            table.append({'model': name, 'CV RMSE': f"{r['cv_mean']:.3f} ± {r['cv_std']:.3f}",
                          'test MAE': f"{t['MAE']:.3f}", 'test RMSE': f"{t['RMSE']:.3f}", 'test R2': f"{t['R2']:.3f}",
                          'fit s': r['fit_seconds']})
        else:
            table.append({'model': name, 'CV F1': f"{r['cv_mean']:.3f} ± {r['cv_std']:.3f}",
                          'test acc': f"{t['Accuracy']:.3f}", 'test F1': f"{t['F1']:.3f}",
                          'test AUC': f"{t.get('ROC_AUC', float('nan')):.3f}", 'fit s': r['fit_seconds']})
    print(pd.DataFrame(table).to_string(index=False))
    print(f"Selected by {block['selection_rule']} on the training data: {block['selected_by_cv']}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--data', required=True, help='CSV file with one labelled row per example')
    ap.add_argument('--sep', default=',', help='column separator (UCI file uses ;)')
    ap.add_argument('--target', required=True, help='column to predict')
    ap.add_argument('--task', choices=['regression', 'classification', 'both'], default='both')
    ap.add_argument('--pass-mark', type=float, default=10, help='classification: label 1 if target >= this value')
    ap.add_argument('--drop', nargs='*', default=[], help='columns to leave out of the features')
    ap.add_argument('--group-col', default=None, help='keep rows with the same value on one side of every split')
    ap.add_argument('--out', required=True, help='folder for results.json and saved models')
    args = ap.parse_args()

    df = pd.read_csv(args.data, sep=args.sep)
    groups = df[args.group_col].to_numpy() if args.group_col else None
    y_raw = df[args.target]
    leave_out = set(args.drop) | {args.target} | ({args.group_col} if args.group_col else set())
    X = df.drop(columns=[c for c in leave_out if c in df.columns])
    cat_cols = [c for c in X.columns if X[c].dtype == object or pd.api.types.is_string_dtype(X[c])]
    num_cols = [c for c in X.columns if c not in cat_cols]

    tasks = ['regression', 'classification'] if args.task == 'both' else [args.task]
    report = {'data': os.path.basename(args.data), 'rows': int(len(df)), 'target': args.target,
              'features': {'numeric': num_cols, 'categorical': cat_cols},
              'left_out': sorted(leave_out - {args.target}), 'seed': SEED, 'results': {}}
    for task in tasks:
        y = y_raw if task == 'regression' else (y_raw >= args.pass_mark).astype(int)
        block = run_task(task, X, y, groups, num_cols, cat_cols, args.out)
        report['results'][task] = block
        print_table(task, block)

    os.makedirs(args.out, exist_ok=True)
    with open(os.path.join(args.out, 'results.json'), 'w') as f:
        json.dump(report, f, indent=2)
    print(f"\nWrote {os.path.join(args.out, 'results.json')}")


if __name__ == '__main__':
    main()
