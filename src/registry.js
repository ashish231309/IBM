// Shared UI state and action registry. Kept free of imports so pages and the app shell can both use it
// without a circular dependency.
export const ui = {
  minScore: 0,
  mustOnly: false,
  query: '',
  selected: new Set(),
  customise: false,
  bias: null,
  aiTip: {},
  results: null,
  resultsKey: '',
  candidateResults: null,
  candidateKey: '',
  flash: '',
  builderExport: { pdf: true, docx: false },
};

export const actions = {};
export const changes = {};
export function register(a, c = {}) {
  Object.assign(actions, a);
  Object.assign(changes, c);
}

