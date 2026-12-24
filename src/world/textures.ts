import * as THREE from 'three';
import { NOISE_SIZE } from './noise';

const tile = (tex: THREE.DataTexture, anisotropy: number) => {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = anisotropy; tex.needsUpdate = true; return tex;
};
export const noiseTexture = (half: Uint16Array<ArrayBuffer>) => tile(new THREE.DataTexture(half, NOISE_SIZE, NOISE_SIZE, THREE.RGBAFormat, THREE.HalfFloatType), 8);
export const rippleTexture = (d: Uint8Array<ArrayBuffer>) => tile(new THREE.DataTexture(d, 1024, 1024), 16);
