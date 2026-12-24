import * as THREE from 'three';
import { FOREST, SNOW } from './place';

/** Haze on a clear day; storms thicken it. Mountain air is clearer. */
export const FOG_DENSITY = SNOW ? 0.00085 : FOREST ? 0.0042 : 0.0025;
const v3 = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), rgb = () => ({ value: new THREE.Color() });

/** Uniform objects shared by every shader that needs to agree on the world. daylight.ts sets the light and sky ones. */
export const shared = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  uHeight: { value: null as THREE.Texture | null },
  uRipple: { value: null as THREE.Texture | null },
  /** Towards the main light, which is the sun by day and the moon by night, and its colour times strength. */
  uSunDir: v3(0, 1, 0),
  uSunCol: rgb(),
  /** Light from the whole sky, 1 in the afternoon. */
  uAmb: rgb(),
  /** Towards the sun itself, even when it has set; the moon; how much of the stars shows. */
  uSolar: v3(0, 1, 0), uMoon: v3(0, 1, 0), uNight: { value: 0 }, /** strength of the northern lights */ uAurora: { value: 0 },
  /** A shooting star: where its head is and how bright, and where its trail ends. */
  uMeteor: { value: new THREE.Vector4() }, uMeteorTail: v3(),
  /** Sky colours: near the horizon, overhead, around the sun, and the glare right beside it. */
  uSkyH: rgb(), uSkyZ: rgb(), uSkyW: rgb(), uSkyG: rgb(),
  /** A soft light on the car alone, for the lobby. Black while driving. */
  uShow: rgb(),
  uTracks: { value: null as THREE.Texture | null },
  /** xy: centre of the track window, z: its size in metres, w: texel size */
  uTrackWin: { value: new THREE.Vector4(0, 0, 128, 128 / 2048) },
  /** See wind.ts */
  uWind: v3(0.4, 0, 0),
  uFogCol: rgb(),
  uFogDen: { value: FOG_DENSITY },
  /** How hard it rains and how muddy the car is, 0 to 1; only in the forest. */ uRain: { value: 0 }, uMud: { value: 0 },
  /** The forest's puddles: where wheels last broke the surface (place, moment, strength), and the last picture with distance in its alpha, to look up reflections in. */
  uWake: { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, -100, 0)) }, uWakeLast: { value: -100 }, uMirror: { value: null as THREE.Texture | null }, uMirrorVP: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 },
  /** World to car, and the strength of its head and tail lights. */
  uCarInv: { value: new THREE.Matrix4() }, uHead: rgb(), uTail: rgb(),
};

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSkyH,uSkyZ,uSkyW,uSkyG,uSolar;
vec3 skyColor(vec3 d){
  float y=max(d.y,0.0), mu=max(dot(d,uSolar),0.0);
  vec3 c=mix(uSkyH,uSkyZ,pow(smoothstep(0.0,0.75,y),0.55));
  c=mix(c,uSkyW,0.45*pow(mu,5.0)*(1.0-0.5*y));
  return c+uSkyG*pow(mu,48.0);
}`;

/** Light that the car's lamps put on dust and water, which are not drawn with the standard lights. */
export const LAMP_GLSL = /* glsl */ `
uniform mat4 uCarInv; uniform vec3 uHead,uTail;
vec3 lampLight(vec3 w){
  vec3 p=(uCarInv*vec4(w,1.0)).xyz; float z=p.z-1.9, b=-p.z-1.7, s=0.85+0.42*max(z,0.0), up=(p.y-0.3)/(0.55+0.16*max(z,0.0));
  vec3 q=vec3(p.x,p.y-0.3,min(p.z+2.0,0.0));
  return uHead*smoothstep(0.0,1.2,z)*exp(-p.x*p.x/(s*s)-up*up)/(1.0+0.012*z*z)+uTail*smoothstep(-0.3,0.5,b)/(0.5+1.4*dot(q,q));
}`;

/** uWind: x gust strength 0-1, y how far the storm has travelled downwind, z storm strength 0-1 */
export const WIND_GLSL = /* glsl */ `
uniform vec3 uWind;
float stormBand(vec2 p,float ragged){ float d=dot(p,vec2(0.8,-0.6))-uWind.y+ragged; return uWind.z*smoothstep(42.0,16.0,d)*smoothstep(-95.0,-25.0,d); }`;
