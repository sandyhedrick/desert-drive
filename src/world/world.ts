import type * as THREE from 'three';
import type { GameAudio } from '../audio';
import type { Vehicle } from '../car/vehicle';
import type { Spray } from '../fx/spray';
import type { startWork } from '../work';
import type { Birds } from './birds';
import type { Solid, Spot } from './makings';
import type { Daylight } from './daylight';
import type { Scatter } from './scatter';
import type { Wind } from './wind';

export type Work = ReturnType<typeof startWork>;
/** What moves in a world needs to know about the moment. */
export interface Now { car: Vehicle; wind: Wind; day: Daylight; started: boolean; resting: boolean; /** which way the camera looks */ yaw: number }
export interface Life {
  birds: Birds | null;
  /** Runs before the car moves, for things that push it. */ before(dt: number, now: Now): void;
  after(dt: number, now: Now): void;
  /** for debugging */ parts: object;
}
/** One end of the film view and the other, what it looks at (height above the fire), and how wide. */
export interface Shot { from: number[]; to: number[]; look: number[]; fov: number }
export interface Stop { fire: Spot; park: Spot & { yaw: number }; tip: string; /** for the map */ place: Spot & { name: string }; /** for a wide screen, then an upright one */ shots: [Shot, Shot]; /** the way the quiet view would rather look */ face: number }
/** Everything that makes one place different from another. main.ts runs the car, camera, light and sound the same way in all of them. */
export interface World {
  /** shown while loading: land, plants, water */ words: [string, string, string];
  home: { x: number; z: number; yaw: number };
  /** where the driving camera looks at first */ yaw: number;
  /** the lobby camera, if it differs: how far it looks down, how far away it is, and how high above the car it aims */ low?: { pitch: number; dist: number; aim: number };
  /** which way the lobby camera faces at this hour */ scenic(hour: number): number;
  /** a fire to rest by and a place to park, if there is one */ stop: Stop | null;
  plant(scene: THREE.Scene, work: Work): Promise<{ scatter: Scatter; solids: Solid[] }>;
  land(scene: THREE.Scene, work: Work): Promise<void>;
  live(scene: THREE.Scene, car: Vehicle, spray: Spray, audio: () => GameAudio, scatter: Scatter): Life;
}
