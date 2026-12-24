import { type Place, setPlace } from '../world/place';
import { type Job, JOBS } from './jobs';

/** Every array inside a result, to be handed over without copying. */
const buffers = (v: unknown): ArrayBuffer[] => ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : v && typeof v === 'object' ? Object.values(v).flatMap(buffers) : [];
self.onmessage = (e: MessageEvent<{ job: Job; place: Place }>) => { setPlace(e.data.place); JOBS[e.data.job]((key, value) => self.postMessage({ key, value }, { transfer: buffers(value) })); self.postMessage({ done: true }); };
