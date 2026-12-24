import { makeSounds, type Sounds } from '../sounds';
import { type Chunk, makeChunks, makeField } from '../world/land';
import { makeNoise, makeRipples } from '../world/noise';
import { makeRocks, type Rocks } from '../world/rocks';

/** What the background workers make while the main thread sets up the scene. Each job hands over its results as they are done. */
export interface Made { noise: ReturnType<typeof makeNoise>; ripples: Uint8Array<ArrayBuffer>; field: Float32Array<ArrayBuffer>; chunks: Chunk[]; sounds: Sounds; rocks: Rocks }
export type Give = <K extends keyof Made>(key: K, value: Made[K]) => void;
export const JOBS = {
  noise: (give: Give) => give('noise', makeNoise()),
  ripples: (give: Give) => give('ripples', makeRipples()),
  land: (give: Give) => { give('field', makeField()); give('chunks', makeChunks()); },
  rocks: (give: Give) => give('rocks', makeRocks()),
  sounds: (give: Give) => give('sounds', makeSounds()),
};
export type Job = keyof typeof JOBS;
