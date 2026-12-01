// v2 plan 2b: cache keys for the shared read cache (lib/requestCache.ts). Table first, so invalidate('<table>:')
// clears every key of a table; one builder per kind of read lives with its reader, so two readers of the same rows
// build the same key. No imports, so Vitest can load it.

/** `<table>:<userId>:<scope...>` */
export function tableKey(table: string, userId: string, ...scope: Array<string | number>): string {
  return [table, userId, ...scope].join(':');
}

/** The last 24 hours of meal protein: read by the recovery score and by the recovery inputs, so one key. */
export const protein24hKey = (userId: string): string => tableKey('meal_logs', userId, 'protein-24h');

/** Exercise names in any order or case give one key. */
export function namesKey(names: string[]): string {
  return Array.from(new Set(names.map((n) => n.toLowerCase()))).sort().join('|');
}

/** The local calendar day, so a day-scoped key never reads yesterday's cache after midnight. */
export function localDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
