export const SUITE_NAMES = ['smoke', 'load', 'stress', 'spike', 'soak'] as const;

export type SuiteName = (typeof SUITE_NAMES)[number];
