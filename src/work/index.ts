import { PLACE } from '../world/place';
import { type Job, JOBS, type Made } from './jobs';

/** Start all background jobs, each on its own thread. Where workers are not available the job runs here instead. */
export function startWork(): { [K in keyof Made]: Promise<Made[K]> } {
  const done = {} as Record<keyof Made, (v: never) => void>, out = {} as Record<keyof Made, Promise<unknown>>, got = new Set<string>();
  for (const k of ['noise', 'ripples', 'field', 'chunks', 'rocks', 'sounds'] as const) out[k] = new Promise((go) => { done[k] = go; });
  const give = (key: keyof Made, value: unknown) => { if (!got.has(key)) { got.add(key); done[key](value as never); } };
  for (const job of Object.keys(JOBS) as Job[]) {
    const here = () => JOBS[job](give);
    try {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { if (e.data.done) w.terminate(); else give(e.data.key, e.data.value); };
      w.onerror = () => { w.terminate(); here(); }; w.postMessage({ job, place: PLACE });
    } catch { here(); }
  }
  return out as { [K in keyof Made]: Promise<Made[K]> };
}
