import * as THREE from 'three';
import { FOREST } from './world/place';
import { shared } from './world/shared';

/** Renders in linear HDR so that water, foam and dust blend correctly, then applies one light film-style grade. */
export class Pipeline {
  rt: THREE.WebGLRenderTarget; quad: THREE.Mesh; cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); mat: THREE.ShaderMaterial;
  /** Only in the forest: a small copy of the last picture with the distance of everything in it, which puddles look up their reflections in. */
  private mirror?: { rt: THREE.WebGLRenderTarget; quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; on: boolean };
  constructor(public renderer: THREE.WebGLRenderer) {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: this.rt.texture }, uNight: shared.uNight }, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      fragmentShader: /* glsl */ `varying vec2 v; uniform sampler2D t; uniform float uNight;
#ifndef GLOW
#define GLOW 16
#endif
vec3 fit(vec3 x){ vec3 a=x*(x+0.0245786)-0.000090537, b=x*(0.983729*x+0.4329510)+0.238081; return a/b; }
void main(){
  vec3 c=texture2D(t,v).rgb; vec2 q=v-0.5;
  // A soft lens glow: a wide, sparse blur laid gently over the picture.
#if GLOW>0
  vec3 g=vec3(0.0); vec2 px=vec2(1.0)/vec2(textureSize(t,0)); float j=fract(sin(dot(gl_FragCoord.xy,vec2(41.3,289.1)))*4375.5)*6.283;
  for(int i=0;i<GLOW;i++){ float r=sqrt((float(i)+0.5)/float(GLOW))*34.0*px.y*float(textureSize(t,0).y)/1080.0, a=float(i)*2.39996+j; g+=min(texture2D(t,v+vec2(cos(a)*float(textureSize(t,0).y)/float(textureSize(t,0).x),sin(a))*r).rgb,vec3(3.0)); }
  c=mix(c,g/float(GLOW),0.11);
#endif
  c*=1.0-0.42*dot(q,q);
  // In moonlight the eye loses colour and leans to blue; anything lit by a lamp keeps its own.
  float L=dot(c,vec3(0.25,0.60,0.15)); c=mix(c,L*vec3(0.72,0.98,1.52),0.72*uNight*(1.0-smoothstep(0.10,0.34,max(c.r,c.g))));
  c=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777)*c; c=fit(c);
  c=clamp(mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602)*c,0.0,1.0);
  c=clamp(mix(vec3(dot(c,vec3(0.2126,0.7152,0.0722))),c,1.10),0.0,1.0);
  c=c*vec3(0.983,0.975,0.965)+vec3(0.011,0.0065,0.006)*(1.0-c);
  c=mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(0.0031308,c));
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/255.0;
  gl_FragColor=vec4(c,1.0);
}`,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false;
    if (FOREST) {
      this.rt.depthTexture = new THREE.DepthTexture(4, 4);
      const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }), mat = new THREE.ShaderMaterial({ uniforms: { t: { value: this.rt.texture }, d: { value: this.rt.depthTexture }, nf: { value: new THREE.Vector2(0.3, 1000) } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
        vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.0,1.0); }', fragmentShader: 'varying vec2 v; uniform sampler2D t,d; uniform vec2 nf; void main(){ float z=texture2D(d,v).r*2.0-1.0; gl_FragColor=vec4(min(texture2D(t,v).rgb,vec3(8.0)),2.0*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x))); }' });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; this.mirror = { rt, quad, on: true };
    }
  }
  /** Smoothing of edges, and how finely the lens glow is worked out. */
  quality(samples: number, glow: number) { if (this.mirror) { this.mirror.on = glow > 0; if (!glow) shared.uMirrorOn.value = 0; } if (this.rt.samples !== samples) { this.rt.samples = samples; this.rt.dispose(); } if (this.mat.defines?.GLOW !== glow) { this.mat.defines = { GLOW: glow }; this.mat.needsUpdate = true; } }
  setSize(w: number, h: number, dpr: number) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.rt.setSize(Math.round(w * dpr), Math.round(h * dpr)); this.mirror?.rt.setSize(Math.round(w * dpr / 2), Math.round(h * dpr / 2)); shared.uMirrorOn.value = 0; }
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer.setRenderTarget(this.rt); this.renderer.render(scene, camera);
    if (this.mirror?.on) { const { rt, quad } = this.mirror; shared.uMirror.value = null; quad.material.uniforms.nf.value.set(camera.near, camera.far); this.renderer.setRenderTarget(rt); this.renderer.render(quad, this.cam); shared.uMirror.value = rt.texture; shared.uMirrorVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); shared.uMirrorOn.value = 1; }
    this.renderer.setRenderTarget(null); this.renderer.render(this.quad, this.cam);
  }
}
