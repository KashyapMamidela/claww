import { describe, expect, it, vi } from 'vitest';
import { classifyInsertError, createSetQueue, MAX_QUEUE, type QueuedSet, type QueueStorage, type SendResult, type SetPayload } from './setQueue';

function memoryStorage(initial: QueuedSet[] = []): QueueStorage & { saved: QueuedSet[] } {
  const store = { saved: initial.map((x) => ({ ...x })) };
  return {
    get saved() {
      return store.saved;
    },
    async load() {
      return store.saved.map((x) => ({ ...x }));
    },
    async save(items) {
      store.saved = items.map((x) => ({ ...x }));
    },
  };
}

const payload = (n: number): SetPayload => ({
  user_id: 'u1',
  exercise_id: null,
  exercise_name: `Ex ${n}`,
  sets: 1,
  reps_prescribed: 10,
  reps_achieved: 10,
  weight_prescribed: 0,
  weight_achieved: 0,
  completed_at: '2026-10-11T10:00:00.000Z',
});

describe('createSetQueue, one write per tap (v2 plan 2b)', () => {
  it('flush called twice at once sends each item once', async () => {
    const sent: string[] = [];
    const q = createSetQueue(memoryStorage([{ clientId: 'a', payload: payload(1), attempts: 0 }]), async (it) => {
      sent.push(it.clientId);
      await new Promise((r) => setTimeout(r, 5));
      return 'inserted';
    });
    await Promise.all([q.flush(), q.flush()]);
    expect(sent).toEqual(['a']);
  });

  it('a tap while a flush is finishing is sent by the time its own enqueue returns', async () => {
    const sent: string[] = [];
    const q = createSetQueue(memoryStorage([{ clientId: 'a', payload: payload(1), attempts: 0 }]), async (it) => {
      sent.push(it.clientId);
      return 'inserted';
    });
    const first = q.flush();
    await Promise.resolve(); // the running flush is mid-way when the tap arrives
    await q.enqueue('b', payload(2));
    await first;
    expect(sent.sort()).toEqual(['a', 'b']);
    expect(await q.pending()).toBe(0);
  });

  it('two taps are two rows and the same tap twice is one', async () => {
    const sent: string[] = [];
    const q = createSetQueue(memoryStorage(), async (it) => {
      sent.push(it.clientId);
      return 'inserted';
    });
    await Promise.all([q.enqueue('t1', payload(1)), q.enqueue('t2', payload(2)), q.enqueue('t1', payload(1))]);
    expect(sent.sort()).toEqual(['t1', 't2']);
  });
});

describe('createSetQueue', () => {
  it('sends immediately when online and leaves nothing queued', async () => {
    const storage = memoryStorage();
    const sent: string[] = [];
    const q = createSetQueue(storage, async (it) => {
      sent.push(it.clientId);
      return 'inserted';
    });
    await q.enqueue('a', payload(1));
    expect(sent).toEqual(['a']);
    expect(await q.pending()).toBe(0);
    expect(storage.saved).toEqual([]);
  });

  it('keeps sets queued and persisted while offline, then flushes them in order', async () => {
    const storage = memoryStorage();
    let online = false;
    const sent: string[] = [];
    const q = createSetQueue(storage, async (it) => {
      if (!online) return 'retry';
      sent.push(it.clientId);
      return 'inserted';
    });
    await q.enqueue('a', payload(1));
    await q.enqueue('b', payload(2));
    expect(await q.pending()).toBe(2);
    expect(storage.saved.map((x) => x.clientId)).toEqual(['a', 'b']);
    expect(storage.saved[0].attempts).toBeGreaterThan(0);

    online = true;
    await q.flush();
    expect(sent).toEqual(['a', 'b']);
    expect(await q.pending()).toBe(0);
  });

  it('survives a restart: a new queue on the same storage sends what was left', async () => {
    const storage = memoryStorage();
    const offline = createSetQueue(storage, async () => 'retry');
    await offline.enqueue('a', payload(1));

    const sent: string[] = [];
    const restarted = createSetQueue(storage, async (it) => {
      sent.push(it.clientId);
      return 'inserted';
    });
    await restarted.flush();
    expect(sent).toEqual(['a']);
    expect(storage.saved).toEqual([]);
  });

  it('never queues the same client id twice', async () => {
    const storage = memoryStorage();
    const q = createSetQueue(storage, async () => 'retry');
    await q.enqueue('a', payload(1));
    await q.enqueue('a', payload(1));
    expect(await q.pending()).toBe(1);
  });

  it('drops duplicates and rejected data without calling onInserted', async () => {
    const inserted: string[] = [];
    const results: Record<string, SendResult> = { a: 'duplicate', b: 'drop', c: 'inserted' };
    const q = createSetQueue(memoryStorage(), async (it) => results[it.clientId], (it) => inserted.push(it.clientId));
    await q.enqueue('a', payload(1));
    await q.enqueue('b', payload(2));
    await q.enqueue('c', payload(3));
    expect(inserted).toEqual(['c']);
    expect(await q.pending()).toBe(0);
  });

  it('skips an item it cannot send yet but keeps going with the rest', async () => {
    const storage = memoryStorage([
      { clientId: 'other-user', payload: payload(1), attempts: 0 },
      { clientId: 'mine', payload: payload(2), attempts: 0 },
    ]);
    const sent: string[] = [];
    const q = createSetQueue(storage, async (it) => {
      if (it.clientId === 'other-user') return 'skip';
      sent.push(it.clientId);
      return 'inserted';
    });
    await q.flush();
    expect(sent).toEqual(['mine']);
    expect(storage.saved.map((x) => x.clientId)).toEqual(['other-user']);
  });

  it('treats a throwing sender as a transient failure', async () => {
    const q = createSetQueue(memoryStorage(), async () => {
      throw new Error('boom');
    });
    await q.enqueue('a', payload(1));
    expect(await q.pending()).toBe(1);
  });

  it('runs one flush at a time', async () => {
    let calls = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const q = createSetQueue(memoryStorage([{ clientId: 'a', payload: payload(1), attempts: 0 }]), async () => {
      calls += 1;
      await gate;
      return 'inserted';
    });
    const f1 = q.flush();
    const f2 = q.flush();
    release();
    await Promise.all([f1, f2]);
    expect(calls).toBe(1);
  });

  it('caps the queue so it cannot grow forever', async () => {
    const q = createSetQueue(memoryStorage(), async () => 'retry');
    for (let i = 0; i < MAX_QUEUE + 3; i++) await q.enqueue(`id-${i}`, payload(i));
    expect(await q.pending()).toBe(MAX_QUEUE);
  });
});

describe('classifyInsertError', () => {
  it('retries when there was no database answer', () => {
    expect(classifyInsertError({ message: 'Network request failed' })).toBe('retry');
  });

  it('retries auth, RLS and missing-schema errors', () => {
    for (const code of ['PGRST301', '42501', '42703', '42P10', 'PGRST204', '08006', '57P01']) {
      expect(classifyInsertError({ code })).toBe('retry');
    }
  });

  it('drops genuine data rejections', () => {
    expect(classifyInsertError({ code: '23502' })).toBe('drop');
    expect(classifyInsertError({ code: '22P02' })).toBe('drop');
  });
});

describe('createSetQueue, retry backstop (v2 plan 3, R83)', () => {
  it('a failed send does not stop the next flush', async () => {
    let fail = true;
    const sent: string[] = [];
    const q = createSetQueue(memoryStorage(), async (it) => {
      if (fail) return 'retry';
      sent.push(it.clientId);
      return 'inserted';
    });
    await q.enqueue('a', payload(1));
    expect(await q.pending()).toBe(1);
    fail = false;
    await q.flush();
    expect(sent).toEqual(['a']);
    expect(await q.pending()).toBe(0);
  });

  it('sends a waiting set on its own once the network is back, without another event', async () => {
    vi.useFakeTimers();
    try {
      let online = false;
      const sent: string[] = [];
      const q = createSetQueue(
        memoryStorage(),
        async (it) => {
          if (!online) return 'retry';
          sent.push(it.clientId);
          return 'inserted';
        },
        undefined,
        undefined,
        30_000
      );
      await q.enqueue('a', payload(1));
      expect(sent).toEqual([]);
      online = true;
      await vi.advanceTimersByTimeAsync(30_000);
      expect(sent).toEqual(['a']);
      expect(await q.pending()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops retrying once nothing is waiting', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const q = createSetQueue(memoryStorage(), async () => (++calls, 'inserted'), undefined, undefined, 30_000);
      await q.enqueue('a', payload(1));
      await vi.advanceTimersByTimeAsync(120_000);
      expect(calls).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('createSetQueue, a hung send (bug found by the Plan 3 verifier)', () => {
  it('a send that hangs is given up after the send timeout, so the next attempt can go out', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      const sent: string[] = [];
      const q = createSetQueue(
        memoryStorage(),
        async (it) => {
          calls++;
          if (calls === 1) return new Promise<SendResult>(() => {}); // the network came back but the request never answers
          sent.push(it.clientId);
          return 'inserted';
        },
        undefined,
        undefined,
        5_000,
        8_000
      );
      void q.enqueue('a', payload(1));
      await vi.advanceTimersByTimeAsync(8_000); // the hung send is abandoned
      await vi.advanceTimersByTimeAsync(5_000); // the retry goes out
      expect(sent).toEqual(['a']);
      expect(await q.pending()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('without a send timeout nothing changes: a fast send is sent once', async () => {
    const sent: string[] = [];
    const q = createSetQueue(memoryStorage(), async (it) => (sent.push(it.clientId), 'inserted' as SendResult));
    await q.enqueue('a', payload(1));
    expect(sent).toEqual(['a']);
  });
});

describe('createSetQueue, a send that answers after its timeout (plan 3b task 2)', () => {
  it('awards the XP once when the abandoned send later says inserted, and the retry then sees a duplicate', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      let answerFirst: (r: SendResult) => void = () => {};
      const inserted: string[] = [];
      const q = createSetQueue(
        memoryStorage(),
        (it) => {
          calls++;
          if (calls === 1) return new Promise<SendResult>((res) => (answerFirst = res));
          return Promise.resolve('duplicate' as SendResult); // the retry: the row is already there
        },
        (it) => inserted.push(it.clientId),
        undefined,
        5_000,
        8_000
      );
      void q.enqueue('a', payload(1));
      await vi.advanceTimersByTimeAsync(8_000); // the first send is abandoned
      answerFirst('inserted'); // ...but it had reached the server
      await vi.advanceTimersByTimeAsync(5_000); // the retry runs
      await vi.advanceTimersByTimeAsync(1_000);
      expect(inserted).toEqual(['a']);
      expect(await q.pending()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not award it twice when the retry inserted first and the abandoned send answers inserted afterwards', async () => {
    vi.useFakeTimers();
    try {
      let calls = 0;
      let answerFirst: (r: SendResult) => void = () => {};
      const inserted: string[] = [];
      const q = createSetQueue(
        memoryStorage(),
        () => {
          calls++;
          if (calls === 1) return new Promise<SendResult>((res) => (answerFirst = res));
          return Promise.resolve('inserted' as SendResult);
        },
        (it) => inserted.push(it.clientId),
        undefined,
        5_000,
        8_000
      );
      void q.enqueue('a', payload(1));
      await vi.advanceTimersByTimeAsync(8_000);
      await vi.advanceTimersByTimeAsync(5_000); // the retry inserts and awards
      answerFirst('inserted'); // the abandoned one finally answers
      await vi.advanceTimersByTimeAsync(1_000);
      expect(inserted).toEqual(['a']);
    } finally {
      vi.useRealTimers();
    }
  });
});
