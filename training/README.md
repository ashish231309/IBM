# Training

Offline scripts that train and compare candidate models. Nothing here runs in the app. The app runs in the browser and has no server, so a model must be exported to a format the browser can read before it can ship (not built yet).

## Setup

```bash
python -m venv .venv && . .venv/bin/activate    # .venv is not committed
pip install -r requirements.txt
```

## Run

```bash
python train.py --data data/<file>.csv --sep , --target <column> --out out/<run-name>
```

- `--task regression | classification | both` (default both). Classification labels a row 1 when the target is at least `--pass-mark` (default 10).
- `--drop <columns>` leaves columns out of the features.
- `--group-col <column>` keeps all rows with the same value (for example, one job) on the same side of every split.

Outputs go to `out/<run-name>/`: `results.json`, and the best model for each task as a `.joblib` file.

## Method

- The same 5 regressors and 5 classifiers as the public student-performance project, with the same settings.
- The test split (20%) is used once, for the report. The model is chosen by 5-fold cross-validation on the training split only.
- Preprocessing sits inside each pipeline, so it is fitted inside each fold.
- Unseen categories are encoded as zeros, not errors.
- A dummy baseline is reported, so each model must beat a trivial prediction.

## Data

`data/` is not committed. Put labelled CSV files there. The dry run used the UCI Student Performance dataset (`student-mat.csv`, 395 rows), taken from the public student-performance repository on GitHub (MIT licence; the dataset itself is UCI).

## Dry-run results (UCI, not resumes)

These show the pipeline works. They do not measure ranking quality.

| Run | Best regressor (CV RMSE) | Test R² | Best classifier (CV F1) | Test F1 | Baseline F1 |
|---|---|---|---|---|---|
| All features (includes G1, G2) | Random Forest (1.49) | 0.80 | Gradient Boosting (0.95) | 0.91 | 0.80 |
| Without G1, G2 | Random Forest (3.94) | 0.31 | SVC (0.81) | 0.79 | 0.80 |

Without the two earlier grades, the classifiers barely beat the baseline, and the test set (79 rows) is too small to separate them. Differences of 0.01 to 0.03 are within the cross-validation spread. The two earlier grades carry most of the signal, so any result that depends on one input should be read with that in mind.

## Limits

- Dry-run data does not have job groups, so the group split is not exercised yet.
- Models are saved as `.joblib` files, which only Python can read. Browser export is a separate step.
- A model trained on past hiring decisions learns those decisions, including any bias. Names, gender-coded words and college names must not be features, and the bias check must run on the trained model.
