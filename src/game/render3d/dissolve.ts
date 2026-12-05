/**
 * "Ink bleed" dissolve: a cleared non-goal parcel is eaten away by spreading ink, like a
 * stamp soaking into paper. A value-noise threshold discards fragments; a thin band just
 * above the threshold is painted solid ink. Flat colours only (no glow, no gradient).
 * Each dissolving piece gets throw-away clones; they share one program per base type.
 */
import * as THREE from 'three';
import { INK } from './handcraft';

const NOISE = /* glsl */ `
varying vec3 vDissolvePos;
uniform float uDissolve;
uniform vec3 uInk;
float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dHash(i + vec3(0, 0, 0)), dHash(i + vec3(1, 0, 0)), f.x), mix(dHash(i + vec3(0, 1, 0)), dHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(dHash(i + vec3(0, 0, 1)), dHash(i + vec3(1, 0, 1)), f.x), mix(dHash(i + vec3(0, 1, 1)), dHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

export interface Dissolvable {
  material: THREE.Material;
  amount: { value: number };
}

export function makeDissolve(src: THREE.Material): Dissolvable {
  const m = src.clone();
  const amount = { value: 0 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = amount;
    shader.uniforms.uInk = { value: new THREE.Color(INK) };
    shader.vertexShader = 'varying vec3 vDissolvePos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDissolvePos = position;');
    shader.fragmentShader =
      NOISE +
      shader.fragmentShader
        .replace(
          'void main() {',
          `void main() {
  float dn = dNoise(vDissolvePos * 7.0) * 0.65 + dNoise(vDissolvePos * 19.0) * 0.35;
  if (dn < uDissolve) discard;`,
        )
        .replace(/}\s*$/, '  if (dn < uDissolve + 0.09) gl_FragColor.rgb = uInk;\n}');
  };
  m.customProgramCacheKey = () => `dissolve-${src.type}-${(src as THREE.MeshBasicMaterial).map ? 'map' : 'nomap'}`;
  return { material: m, amount };
}
