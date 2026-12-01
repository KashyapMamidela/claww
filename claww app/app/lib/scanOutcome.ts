// v2 plan 3 (R81): what the plate check screen should say. Pure, so the timeout rule is tested. No imports.

export const PLATE_TIMEOUT_MS = 20_000;

export type ScanKind = 'offline' | 'waiting' | 'too_slow' | 'ok' | 'failed';

export function scanOutcome(i: { offline: boolean; elapsedMs: number; result: 'pending' | 'ok' | 'error' }): ScanKind {
  if (i.offline) return 'offline';
  if (i.result === 'ok') return 'ok';
  if (i.result === 'error') return 'failed';
  return i.elapsedMs >= PLATE_TIMEOUT_MS ? 'too_slow' : 'waiting';
}

export function scanMessage(kind: ScanKind): string {
  switch (kind) {
    case 'offline':
      return "No connection. Log it by name, or take the photo again when you're back online.";
    case 'too_slow':
      return 'That took too long. Try again or log it by name.';
    case 'failed':
      return "Couldn't read that plate. Try again or log it by name.";
    default:
      return '';
  }
}
