// Offline-first set logging (V2 PHASE 2.5; absorbs SHIP PHASE 10.3). Every
// set is written to a local queue first and sent from there, so bad gym
// signal can never lose one. Each item carries a client-generated id and
// the insert ignores duplicates on it, so retrying is always safe. Pure and
// storage/network-agnostic so Vitest can test it; lib/setQueueRuntime.ts
// binds it to AsyncStorage and Supabase.

export interface SetPayload {
  user_id: string;
  exercise_id: string | null;
  exercise_name: string;
  sets: number; // set NUMBER within the exercise
  reps_prescribed: number;
  reps_achieved: number;
  weight_prescribed: number;
  weight_achieved: number;
  /** V2 PHASE 6.3: set number again as its own column, reps left in the tank (0-3, 3 = 3+) and the session this set belongs to. */
  set_number?: number;
  rir?: number | null;
  session_id?: string | null;
  /** NG PHASE 3.6: a timed block (cardio, yoga, mobility). duration_minutes exists since the ad-hoc sessions; distance_km is new and only sent when the user entered one. */
  duration_minutes?: number;
  distance_km?: number;
  /** When the set was actually done on the phone — kept so a late flush doesn't move it to the wrong day. */
  completed_at: string;
}

/** One queued write: a client-generated id (so retries are safe), what to send, and how many times it has failed. */
export interface QueuedItem<P> {
  clientId: string;
  payload: P;
  attempts: number;
}

export type QueuedSet = QueuedItem<SetPayload>;

/**
 * - inserted: saved now.
 * - duplicate: already saved by an earlier attempt (safe to drop).
 * - retry: transient (network, auth, schema not ready) — stop and try the whole queue later.
 * - skip: can't send this one right now (e.g. a different signed-in user) — keep it, try the next.
 * - drop: the server rejected the data itself — retrying would fail forever.
 */
export type SendResult = 'inserted' | 'duplicate' | 'retry' | 'skip' | 'drop';

export interface QueueStorage<P = SetPayload> {
  load(): Promise<QueuedItem<P>[]>;
  save(items: QueuedItem<P>[]): Promise<void>;
}

export interface SetQueue<P = SetPayload> {
  enqueue(clientId: string, payload: P): Promise<void>;
  flush(): Promise<void>;
  pending(): Promise<number>;
  /** Is this write still waiting to be sent? */
  has(clientId: string): Promise<boolean>;
}

/** Keeps the device from growing a queue without bound if something is badly wrong. */
export const MAX_QUEUE = 1000;

/** The queue itself, for any kind of write (NG PHASE 14 reuses it for meals, water, sleep and pen decisions). */
export function createSetQueue<P = SetPayload>(
  storage: QueueStorage<P>,
  send: (item: QueuedItem<P>) => Promise<SendResult>,
  onInserted?: (item: QueuedItem<P>) => void,
  onDropped?: (item: QueuedItem<P>) => void,
  /** v2 plan 3 (R83): after a pass that ended on a failed send, try again by itself after this long. */
  retryMs?: number,
  /** A send that has not answered after this long is given up as a failed attempt (React Native's fetch has no timeout of its own). */
  sendTimeoutMs?: number
): SetQueue<P> {
  let items: QueuedItem<P>[] | null = null;
  let flushing: Promise<void> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let wantRetry = false;
  // Items whose XP was already awarded this session: a send that answers after its timeout must not award it a second time.
  const awarded = new Set<string>();
  function awardOnce(item: QueuedItem<P>): void {
    if (awarded.has(item.clientId)) return;
    awarded.add(item.clientId);
    onInserted?.(item);
  }
  function dropFromList(item: QueuedItem<P>): void {
    const at = (items ?? []).indexOf(item);
    if (at >= 0) (items as QueuedItem<P>[]).splice(at, 1);
  }
  // Writes go through one chain so a slow save can't overwrite a newer one.
  let writes: Promise<void> = Promise.resolve();

  // One read of the stored queue, shared by every caller that arrives before it finishes. Two callers each reading it
  // gave two separate lists, and the later one replaced the earlier, dropping a tap that had just been added to it.
  let loading: Promise<QueuedItem<P>[]> | null = null;
  function load(): Promise<QueuedItem<P>[]> {
    if (items !== null) return Promise.resolve(items);
    loading ??= storage.load().then(
      (loaded) => (items = loaded),
      () => (items = [])
    );
    return loading;
  }

  function persist(): Promise<void> {
    const snapshot = [...(items ?? [])];
    writes = writes.then(() => storage.save(snapshot)).catch(() => {});
    return writes;
  }

  // A request started the moment the network comes back can hang for a long time (about 25 s on the test phone); every
  // later flush would wait behind it, so a hung send is abandoned. The writes are idempotent (client id), so a late answer is harmless.
  function sendWithTimeout(item: QueuedItem<P>): Promise<SendResult> {
    if (!sendTimeoutMs) return send(item);
    return new Promise<SendResult>((resolve, reject) => {
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        resolve('retry');
      }, sendTimeoutMs);
      send(item).then(
        (r) => {
          clearTimeout(timer);
          if (timedOut) {
            // Abandoned, but it did reach the server: the retry would only see a duplicate and award nothing.
            if (r === 'inserted') {
              dropFromList(item);
              void persist();
              awardOnce(item);
            }
            return;
          }
          resolve(r);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        }
      );
    });
  }

  async function runFlush(): Promise<void> {
    wantRetry = false;
    const list = await load();
    let i = 0;
    while (i < list.length) {
      const item = list[i];
      let result: SendResult;
      try {
        result = await sendWithTimeout(item);
      } catch {
        result = 'retry';
      }
      if (result === 'inserted' || result === 'duplicate' || result === 'drop') {
        const at = list.indexOf(item);
        if (at >= 0) list.splice(at, 1);
        await persist();
        if (result === 'inserted') awardOnce(item);
        if (result === 'drop') onDropped?.(item);
        continue;
      }
      item.attempts += 1;
      await persist();
      if (result === 'retry') {
        wantRetry = true;
        return;
      }
      i += 1; // skip: leave it queued, move on
    }
  }

  return {
    async enqueue(clientId, payload) {
      const list = await load();
      if (!list.some((it) => it.clientId === clientId)) {
        list.push({ clientId, payload, attempts: 0 });
        if (list.length > MAX_QUEUE) list.splice(0, list.length - MAX_QUEUE);
        await persist();
      }
      await this.flush();
    },
    flush() {
      if (!flushing) {
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        flushing = runFlush().finally(() => {
          flushing = null;
          // A failed send used to wait for the next network or foreground event; a missed one meant a stuck banner.
          if (retryMs && wantRetry) retryTimer = setTimeout(() => void this.flush(), retryMs);
        });
      }
      return flushing;
    },
    async pending() {
      return (await load()).length;
    },
    async has(clientId) {
      return (await load()).some((it) => it.clientId === clientId);
    },
  };
}

interface PostgrestLikeError {
  code?: string | null;
  message?: string | null;
}

/**
 * Turns a Supabase insert error into a queue decision. No error code means
 * the request never got a database answer (offline, timeout) — retry. Auth
 * problems and "the column/index isn't there yet" are retried too, so an app
 * update that ships before its schema change can't throw sets away. Anything
 * else is a real rejection of the data.
 */
export function classifyInsertError(error: PostgrestLikeError): SendResult {
  const code = error.code ?? '';
  if (!code) return 'retry';
  if (code.startsWith('PGRST3')) return 'retry'; // JWT expired / auth
  if (code === '42703' || code === '42P10' || code === 'PGRST204') return 'retry'; // column or conflict target missing
  if (code === '42501') return 'retry'; // RLS: session not ready yet
  if (code.startsWith('08') || code.startsWith('53') || code.startsWith('57')) return 'retry'; // connection, resources, shutdown
  return 'drop';
}
