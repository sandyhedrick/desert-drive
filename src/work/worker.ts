import { type Job, JOBS } from './jobs';

/** Every array inside a result, to be handed over without copying. */
const buffers = (v: unknown): ArrayBuffer[] => ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : v && typeof v === 'object' ? Object.values(v).flatMap(buffers) : [];
self.onmessage = (e: MessageEvent<Job>) => { JOBS[e.data]((key, value) => self.postMessage({ key, value }, { transfer: buffers(value) })); self.postMessage({ done: true }); };
