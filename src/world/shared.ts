import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.82, 0.45, 0.34).normalize();
export const SUN_COLOR = new THREE.Color(1.0, 0.76, 0.505);
export const SUN_INTENSITY = 5.5;
export const FOG_COLOR = new THREE.Color(0.875, 0.73, 0.59);
export const FOG_DENSITY = 0.0025;

/** Uniform objects shared by every shader that needs to agree on the world. */
export const shared = {
  uTime: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  uHeight: { value: null as THREE.Texture | null },
  uRipple: { value: null as THREE.Texture | null },
  uSunDir: { value: SUN_DIR },
  uSunCol: { value: SUN_COLOR.clone().multiplyScalar(SUN_INTENSITY) },
  uTracks: { value: null as THREE.Texture | null },
  /** xy: centre of the track window, z: its size in metres, w: texel size */
  uTrackWin: { value: new THREE.Vector4(0, 0, 128, 128 / 2048) },
  /** See wind.ts */
  uWind: { value: new THREE.Vector3(0.4, 0, 0) },
  uFogCol: { value: FOG_COLOR },
  uFogDen: { value: FOG_DENSITY },
};

export const SKY_GLSL = /* glsl */ `
vec3 skyColor(vec3 d, vec3 sunDir){
  float y=max(d.y,0.0), mu=max(dot(d,sunDir),0.0);
  vec3 c=mix(vec3(0.88,0.74,0.63),vec3(0.35,0.45,0.72),pow(smoothstep(0.0,0.75,y),0.55));
  c=mix(c,vec3(1.0,0.80,0.56),0.45*pow(mu,5.0)*(1.0-0.5*y));
  return c+vec3(1.0,0.8,0.55)*0.8*pow(mu,48.0);
}`;

/** uWind: x gust strength 0-1, y how far the storm has travelled downwind, z storm strength 0-1 */
export const WIND_GLSL = /* glsl */ `
uniform vec3 uWind;
float stormBand(vec2 p,float ragged){ float d=dot(p,vec2(0.8,-0.6))-uWind.y+ragged; return uWind.z*smoothstep(42.0,16.0,d)*smoothstep(-95.0,-25.0,d); }`;
