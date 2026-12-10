/** Plan 5b: retired catalog rows are hidden. The column exists only after docs/v2-pending-5b.sql is applied, so a row without it counts as live. */
export function withoutRetired<T extends { retired?: boolean | null }>(rows: T[] | null | undefined): T[] {
  return (rows ?? []).filter((r) => r.retired !== true);
}
