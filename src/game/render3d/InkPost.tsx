import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { INK } from './handcraft';

/**
 * High-tier post pass (ART_DIRECTION "Kraft & Ink"): one full-screen draw that
 *  1. inks every silhouette with a depth-based Sobel edge (scenery has no hull outlines),
 *  2. lays a static paper grain + fibre texture over the whole frame (multiply, no glow),
 * then tone-maps to the screen. No bloom, no blur, no gradients.
 */
const frag = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 texel;
uniform vec3 ink;
uniform float edgeStrength;
varying vec2 vUv;

float d(vec2 o) { return texture2D(tDepth, vUv + o * texel).r; }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec4 col = texture2D(tColor, vUv);
  // Sobel on (orthographic, linear) depth
  float tl = d(vec2(-1.0, 1.0)), t = d(vec2(0.0, 1.0)), tr = d(vec2(1.0, 1.0));
  float l = d(vec2(-1.0, 0.0)), r = d(vec2(1.0, 0.0));
  float bl = d(vec2(-1.0, -1.0)), b = d(vec2(0.0, -1.0)), br = d(vec2(1.0, -1.0));
  float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
  float gy = -bl - 2.0 * b - br + tl + 2.0 * t + tr;
  float g = sqrt(gx * gx + gy * gy);
  // wobble the threshold along the screen so the line weight breathes like a pen
  float wob = vnoise(gl_FragCoord.xy * 0.035);
  float edge = smoothstep(0.0016 + wob * 0.0012, 0.0034 + wob * 0.0012, g) * edgeStrength;
  vec3 c = mix(col.rgb, ink, edge * 0.85);
  // paper: fine tooth + long fibres + faint blotches (static, screen-anchored)
  vec2 px = gl_FragCoord.xy;
  float tooth = hash(floor(px));
  float fibre = vnoise(vec2(px.x * 0.02, px.y * 0.35)) * vnoise(vec2(px.x * 0.31, px.y * 0.018));
  float blot = vnoise(px * 0.004);
  float paper = 1.0 - 0.045 * tooth - 0.07 * fibre - 0.04 * blot;
  gl_FragColor = vec4(c * paper, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export function InkPost() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const { rt, quad, postScene, postCam, mat } = useMemo(() => {
    const isGL2 = gl.capabilities.isWebGL2;
    const rt = new THREE.WebGLRenderTarget(2, 2, { samples: isGL2 ? 4 : 0, depthBuffer: true });
    rt.depthTexture = new THREE.DepthTexture(2, 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: rt.texture },
        tDepth: { value: rt.depthTexture },
        texel: { value: new THREE.Vector2(1 / 2, 1 / 2) },
        ink: { value: new THREE.Color(INK) },
        edgeStrength: { value: 1 },
      },
      vertexShader: vert,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const postScene = new THREE.Scene();
    postScene.add(quad);
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    return { rt, quad, postScene, postCam, mat };
  }, [gl]);

  useEffect(() => {
    const w = Math.max(2, Math.floor(size.width * dpr));
    const h = Math.max(2, Math.floor(size.height * dpr));
    rt.setSize(w, h);
    // keep the line about 1 CSS px wide whatever the DPR
    (mat.uniforms.texel!.value as THREE.Vector2).set(dpr / w, dpr / h);
  }, [rt, mat, size.width, size.height, dpr]);

  useEffect(
    () => () => {
      rt.depthTexture?.dispose();
      rt.dispose();
      mat.dispose();
      quad.geometry.dispose();
    },
    [rt, mat, quad],
  );

  // priority 1: R3F stops auto-rendering and lets this pass own the frame
  useFrame(() => {
    gl.setRenderTarget(rt);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.render(postScene, postCam);
  }, 1);
  return null;
}
