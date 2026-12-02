export const MODE: 'public' | 'local' = import.meta.env.MODE === 'local-api' ? 'local' : 'public';
// This migration slice is a preview, not the replacement deployment entry point.
export const LEGACY_BASE: string | null = import.meta.env.DEV
  ? MODE === 'local' ? 'http://127.0.0.1:18271/' : '/legacy-public/'
  : null;
