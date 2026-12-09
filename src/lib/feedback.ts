export const FEEDBACK_CATEGORIES = [
  ['bug', 'Bug — something is broken'],
  ['improvement', 'Improvement'],
  ['suggestion', 'Suggestion or idea'],
  ['complaint', 'Complaint'],
  ['other', 'Anything else'],
] as const;

export const FEEDBACK_CATEGORY_IDS: readonly string[] = FEEDBACK_CATEGORIES.map(([id]) => id);
export const FEEDBACK_STATUSES = ['new', 'reviewed', 'done', 'dismissed'] as const;
