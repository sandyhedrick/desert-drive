import * as THREE from 'three';
import { Devils } from '../fx/devils';
import { Birds } from './birds';
import { buildCamp, CAMP, FIRE, PARK } from './camp';
import { Crabs } from './crabs';
import { Dolphins, type Splash } from './dolphins';
import { NightLife } from './nightlife';
import { buildOcean } from './ocean';
import { buildScatter } from './scatter';
import { buildTerrain } from './terrain';
import { Tumbleweeds } from './tumbleweeds';
import type { World } from './world';

let camp: ReturnType<typeof buildCamp>;
/** Dunes, a shore with waves, and a camp under the palms. */
export const beach: World = {
  words: ['Shaping the dunes', 'Planting the grass', 'Filling the sea'],
  home: { x: 2, z: 53, yaw: 1.3 }, yaw: 0.62,
  // Towards the sun or the moon.
  scenic: (hour) => (hour < 12 ? 0.42 : hour < 17 ? 0.12 : hour < 20 ? -0.37 : 0.2),
  stop: {
    fire: FIRE, park: PARK, tip: 'Park between the stones by the camp for the best view.', place: { x: CAMP.x, z: CAMP.z, name: 'camp' }, face: 0,
    shots: [{ from: [71.6, 1.35, 14.6], to: [67.0, 1.75, 13.6], look: [69.0, 1.45, 29.5], fov: 35 }, { from: [70.4, 2.2, 6.5], to: [67.6, 2.5, 6.0], look: [68.5, 1.7, 29.5], fov: 44 }],
  },
  async plant(scene, work) {
    const scatter = buildScatter(await work.rocks); camp = buildCamp(scatter.pebbles); scene.add(scatter.group, camp.group); return { scatter, solids: camp.solids };
  },
  async land(scene, work) { scene.add(buildTerrain(await work.chunks), buildOcean()); },
  live(scene, car, spray, audio, scatter) {
    const birds = new Birds(car.pos), weeds = new Tumbleweeds(), devils = new Devils(), crabs = new Crabs(car.pos), dolphins = new Dolphins(car.pos), night = new NightLife(scatter.palms);
    const splash: Splash = (x, y, z, vx, vz, size) => { spray.splash(x, y, z, vx, vz, size); audio().water(x, z, size); };
    scene.add(birds.mesh, weeds.mesh, devils.mesh, night.mesh, crabs.mesh, dolphins.mesh);
    return {
      birds, parts: { birds, weeds, devils, crabs, dolphins, night },
      before(dt, { car, wind, started, resting }) {
        camp.update(dt, started && !resting ? 1 - THREE.MathUtils.smoothstep(Math.hypot(car.pos.x - PARK.x, car.pos.z - PARK.z), 22, 34) : 0);
        devils.update(dt, car.pos, wind.gust, car.air);
      },
      after(dt, { car, wind, day, yaw }) {
        weeds.update(dt, car.pos, car.vel, wind.gust); birds.update(dt, car.pos, car.speed, wind.gust, day.dark); night.update(dt, yaw); crabs.update(dt, car.pos, car.speed); dolphins.update(dt, car.pos, splash);
      },
    };
  },
};
