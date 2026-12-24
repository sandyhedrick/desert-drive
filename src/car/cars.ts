import patrolVoice, { type EngineKind, ELECTRIC, FLAT_SIX, V8 } from '../engine';

/** Everything that makes one car different from another. Lengths are metres from the middle of the chassis: +x left, +y up, +z forward. */
export interface CarSpec {
  id: string; name: string; /** for tight places */ short: string; /** one line for the lobby */ about: string; url: string; credit: string;
  /** lifts the model so its arches sit over the wheels */ lift: number; scale: number;
  wheel: { radius: number; xf: number; xr: number; front: number; rear: number; y: number };
  /** two boxes that bump into things, as half width, half height, half length, height and position along the car */ hull: [number, number, number, number, number]; cabin: [number, number, number, number, number];
  mass: number; /** newtons */ push: number; /** m/s */ top: number; /** share of the push at the front wheels */ frontDrive: number; /** on dry sand, on wet sand */ grip: [number, number]; /** how readily it sinks, and how much speed loose sand costs it */ sinks: number; loose: number;
  lamp: { x: number; y: number; z: number; r: number }; tail: { x: number; y: number; z: number }; /** the bonnet camera */ eye: [number, number, number]; voice: EngineKind;
  paint?: [number, number, number]; /** how metallic and how rough the paint is */ coat?: [number, number]; rim?: [number, number, number]; dust?: number;
}

const by = (name: string, page: string, who: string, licence: string, terms: string) => `<a target="_blank" rel="noopener" href="https://sketchfab.com/3d-models/${page}">${name}</a> by ${who}, <a target="_blank" rel="noopener" href="${terms}">${licence}</a>, modified`;

export const CARS: CarSpec[] = [
  { id: 'patrol', name: 'Nissan Patrol', short: 'Patrol', about: 'Steady, tough and at home in the dunes', url: `${import.meta.env.BASE_URL}models/car.glb`, credit: by('Nissan Patrol Y60', 'nissan-patrol-y60-2443ad8459e144edb02b063510b1a6be', 'シRuletăシ', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
    lift: 0.12, scale: 1.12, wheel: { radius: 0.414, xf: 0.874, xr: 0.874, front: 1.378, rear: -1.075, y: -0.12 }, hull: [0.90, 0.32, 2.06, 0.24, 0], cabin: [0.70, 0.34, 1.22, 0.9, -0.62],
    mass: 1450, push: 11500, top: 27, frontDrive: 0.44, grip: [1.04, 1.5], sinks: 1, loose: 0.24, lamp: { x: 0.655, y: 0.345, z: 1.995, r: 0.105 }, tail: { x: 0.80, y: 0.22, z: -2.06 }, eye: [0, 1.06, 0.78], voice: patrolVoice },
  { id: 'g63', name: 'Mercedes G63 AMG', short: 'G63', about: 'Big V8 power that shrugs off soft sand', url: `${import.meta.env.BASE_URL}models/g63.glb`, credit: by('Mersedes-Benz G63 AMG', 'mersedes-benz-g63-amg-e5e2a1d2238048a1a494b3df983c16bb', 'Black Snow', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
    lift: -0.575, scale: 1, wheel: { radius: 0.42, xf: 0.775, xr: 0.775, front: 1.47, rear: -1.315, y: -0.12 }, hull: [0.95, 0.34, 2.2, 0.24, 0], cabin: [0.72, 0.40, 1.5, 0.95, -0.45],
    mass: 1800, push: 16200, top: 31, frontDrive: 0.42, grip: [1.05, 1.5], sinks: 1.05, loose: 0.28, lamp: { x: 0.63, y: 0.355, z: 2.12, r: 0.09 }, tail: { x: 0.72, y: 0.20, z: -2.06 }, eye: [0, 1.0, 0.85], voice: V8, paint: [0.035, 0.037, 0.040], rim: [0.05, 0.05, 0.052], dust: 0.35 },
  { id: 'porsche', name: 'Porsche 911 Turbo S', short: '911', about: 'Flies along wet sand. Hates the dunes', url: `${import.meta.env.BASE_URL}models/porsche.glb`, credit: by('Porsche 911 Turbo S 992', 'porsche-911-turbo-s-992-b364d1710bc24c76ac0c613fbbaea8f0', 'S.K.', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
    lift: -0.48, scale: 1, wheel: { radius: 0.35, xf: 0.785, xr: 0.79, front: 1.275, rear: -1.175, y: -0.12 }, hull: [0.92, 0.25, 2.18, 0.10, 0.03], cabin: [0.60, 0.20, 1.0, 0.56, -0.2],
    mass: 1400, push: 16800, top: 42, frontDrive: 0.34, grip: [1.02, 1.7], sinks: 2, loose: 0.94, lamp: { x: 0.70, y: 0.19, z: 1.80, r: 0.06 }, tail: { x: 0.62, y: 0.25, z: -2.12 }, eye: [0, 0.70, 0.55], voice: FLAT_SIX, paint: [0.010, 0.060, 0.034], rim: [0.10, 0.10, 0.105], dust: 0.3 },
  { id: 'cybertruck', name: 'Tesla Cybertruck', short: 'Cybertruck', about: 'Heavy, silent and quick off the mark', url: `${import.meta.env.BASE_URL}models/cybertruck.glb`, credit: by('Tesla Cybertruck', 'tesla-cybertruck-587a0833e60f465090145b139f6c1bfc', 'Sketcher', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'),
    lift: 0.505, scale: 1, wheel: { radius: 0.465, xf: 0.845, xr: 0.845, front: 1.80, rear: -1.76, y: -0.12 }, hull: [0.98, 0.34, 2.70, 0.26, -0.12], cabin: [0.72, 0.28, 1.4, 0.82, 0],
    mass: 2200, push: 23500, top: 33, frontDrive: 0.48, grip: [1.05, 1.5], sinks: 1.4, loose: 0.55, lamp: { x: 0.72, y: 0.46, z: 2.54, r: 0 }, tail: { x: 0.60, y: 0.76, z: -2.90 }, eye: [0, 1.12, 1.0], voice: ELECTRIC, paint: [0.40, 0.41, 0.42], coat: [0.9, 0.34], rim: [0.03, 0.03, 0.032], dust: 0.35 },
];
export const carById = (id: string) => CARS.find((c) => c.id === id) ?? CARS[0];
