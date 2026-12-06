/**
 * Character Controller + Animation State Machine for the two existing Tripo GLB characters
 * (docs/CHARACTER_ANIMATION_SPEC.md).
 *
 * Both GLBs are a single static mesh: no armature, skin, clips or morph targets. So every
 * "animation" here is a procedural whole-body transform layer (breathing, sway, lean, turn,
 * hop + squash), plus a vertex-shader tail wag on the cat's rear region. Real limb motion
 * needs rigging first; this module is written so rigged clips can replace a state later
 * without changing callers (request(state) stays the API).
 *
 * Pure presentation: never reads or writes game rules. Callers translate game events into
 * requests; priorities + cooldowns keep reactions from spamming.
 */
import * as THREE from 'three';
import { groundedModel, type ArmPose } from './groundedModel';

export type GirlState = 'idle' | 'greeting' | 'readingOrder' | 'pointing' | 'thinking' | 'celebrate' | 'worried';
export type CatState = 'idle' | 'sitting' | 'walking' | 'carryParcel' | 'pushParcel' | 'happyJump' | 'celebrate';
type AnyState = GirlState | CatState;

interface StateSpec {
  /** Higher interrupts lower. idle = 0. */
  priority: number;
  /** Seconds before falling back to the base state; 0 = loops until replaced. */
  duration: number;
  /** Seconds before the same state may be requested again. */
  cooldown: number;
}

const SPECS: Record<AnyState, StateSpec> = {
  idle: { priority: 0, duration: 0, cooldown: 0 },
  sitting: { priority: 0, duration: 0, cooldown: 0 },
  readingOrder: { priority: 1, duration: 4, cooldown: 6 },
  thinking: { priority: 1, duration: 3.2, cooldown: 8 },
  walking: { priority: 1, duration: 0, cooldown: 0 },
  greeting: { priority: 2, duration: 2.2, cooldown: 4 },
  pointing: { priority: 2, duration: 2.4, cooldown: 3 },
  carryParcel: { priority: 2, duration: 1.1, cooldown: 0.5 },
  pushParcel: { priority: 2, duration: 1.2, cooldown: 1.5 },
  worried: { priority: 3, duration: 2.6, cooldown: 5 },
  happyJump: { priority: 3, duration: 0.9, cooldown: 0.4 },
  celebrate: { priority: 4, duration: 0, cooldown: 0 },
};

export interface CharacterOptions {
  name: string;
  /** World height in units after normalising the GLB. */
  height: number;
  /** Optional vertex re-pose for the authored T-ish arms (kept off when null). */
  pose?: ArmPose | null;
  /** Base resting state ('idle' for the girl, 'idle' / 'sitting' for the cat). */
  base?: AnyState;
  /** Tail wag region in raw GLB space (cat only): vertices behind z < tail.z and below tail.top. */
  tail?: { z: number; top: number; amp: number };
  castShadow?: boolean;
}

/**
 * One character: owns its root (place it in the scene), a pivot for whole-body motion and
 * the normalised model. update(dt) is called from a single useFrame per scene.
 */
export class CharacterController<S extends AnyState = AnyState> {
  readonly root = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly model: THREE.Group;
  private readonly ownsGeometry: boolean;
  private state: S;
  private base: S;
  private t = 0;
  private stateT = 0;
  private readonly lastAt = new Map<S, number>();
  private reduced = false;
  private yaw = 0;
  private yawTarget = 0;
  private readonly tailUniform: { value: number } | null = null;
  private readonly shaded: THREE.Material[] = [];
  /** Facing (radians around Y) the character returns to; pointing turns toward `lookAt`. */
  facing = 0;
  lookAt = 0;

  constructor(source: THREE.Object3D, opts: CharacterOptions) {
    this.root.name = opts.name;
    this.model = groundedModel(source, opts.pose ?? null);
    this.ownsGeometry = !!opts.pose;
    this.model.scale.multiplyScalar(opts.height);
    this.model.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = opts.castShadow ?? true;
        o.receiveShadow = false;
      }
    });
    this.pivot.add(this.model);
    this.root.add(this.pivot);
    this.base = (opts.base ?? 'idle') as S;
    this.state = this.base;
    this.t = Math.random() * 10; // desync idle loops between characters (visual only)

    if (opts.tail) {
      // Clone materials so the wag only affects this character, then bend vertices behind
      // tail.z sideways, more toward the tip. Normalised model space: y up, +z = front.
      const u = { value: 0 };
      this.tailUniform = u;
      let minZ = 0;
      this.model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.computeBoundingBox();
          minZ = Math.min(minZ, o.geometry.boundingBox!.min.z);
        }
      });
      this.model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = (o.material as THREE.Material).clone();
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uTail = u;
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTail;')
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              float tz = ${opts.tail!.z.toFixed(4)} ;
              float span = max(0.0001, tz - (${minZ.toFixed(4)}));
              float k = clamp((tz - position.z) / span, 0.0, 1.0) * (1.0 - smoothstep(${opts.tail!.top.toFixed(4)} - 0.06, ${opts.tail!.top.toFixed(4)}, position.y));
              transformed.x += sin(uTail - k * 1.6) * ${opts.tail!.amp.toFixed(4)} * k * k;`,
            );
        };
        m.customProgramCacheKey = () => `tail-${opts.name}`;
        o.material = m;
        this.shaded.push(m);
      });
    }
  }

  /** Parent a prop to the animated body (e.g. the parcel the cat carries). */
  attach(o: THREE.Object3D): void {
    this.pivot.add(o);
  }

  get current(): S {
    return this.state;
  }

  setReducedMotion(on: boolean): void {
    this.reduced = on;
  }

  /** Change the resting state (e.g. cat sits after a loss). */
  setBase(s: S): void {
    const wasBase = this.state === this.base;
    this.base = s;
    if (wasBase) this.enter(s);
  }

  /** Ask for a reaction; ignored while a higher-priority state plays or during cooldown. */
  request(s: S): boolean {
    const spec = SPECS[s];
    const cur = SPECS[this.state];
    const busy = this.state !== this.base && cur.duration > 0 ? this.stateT < cur.duration : this.state !== this.base;
    if (busy && spec.priority < cur.priority) return false;
    const last = this.lastAt.get(s);
    if (last !== undefined && this.t - last < spec.cooldown && this.state !== s) return false;
    this.enter(s);
    return true;
  }

  private enter(s: S): void {
    this.state = s;
    this.stateT = 0;
    this.lastAt.set(s, this.t);
  }

  update(dt: number): void {
    this.t += dt;
    this.stateT += dt;
    const spec = SPECS[this.state];
    if (spec.duration > 0 && this.stateT >= spec.duration) this.enter(this.base);

    const t = this.t;
    const s = this.stateT;
    const calm = this.reduced ? 0 : 1;
    let y = 0;
    let rx = 0;
    let rz = 0;
    let sy = 1;
    let sxz = 1;
    this.yawTarget = this.facing;
    let wag = 2.2; // tail wag speed (rad/s)

    // breathing on every state
    const breathe = Math.sin(t * 2.1) * 0.012 * calm;
    sy += breathe;
    sxz -= breathe * 0.5;

    switch (this.state as AnyState) {
      case 'idle':
        rz = Math.sin(t * 0.9) * 0.025 * calm;
        break;
      case 'sitting':
        sy -= 0.04;
        rz = Math.sin(t * 0.6) * 0.015 * calm;
        wag = 1.2;
        break;
      case 'readingOrder':
        rx = 0.16 * ease(Math.min(1, s * 3)) * (s > SPECS.readingOrder.duration - 0.4 ? (SPECS.readingOrder.duration - s) / 0.4 : 1);
        rz = Math.sin(t * 1.4) * 0.02 * calm;
        break;
      case 'thinking':
        rz = 0.09 * Math.sin(Math.min(1, s * 2.5) * Math.PI * 0.5) * (1 - Math.max(0, s - 2.6) / 0.6);
        y = Math.abs(Math.sin(s * 2.2)) * 0.015 * calm;
        break;
      case 'greeting': {
        // a friendly bounce and side-to-side wave of the whole body
        y = Math.abs(Math.sin(s * 6.5)) * 0.06 * calm * Math.max(0, 1 - s / 2.2);
        rz = Math.sin(s * 9) * 0.07 * calm * Math.max(0, 1 - s / 2.2);
        break;
      }
      case 'pointing':
        this.yawTarget = this.lookAt;
        rx = 0.08 * Math.min(1, s * 4);
        y = Math.max(0, Math.sin(s * 8)) * 0.02 * calm;
        break;
      case 'worried':
        rz = Math.sin(s * 22) * 0.035 * calm * Math.max(0, 1 - s / 1.2);
        rx = -0.06;
        sy -= 0.03;
        break;
      case 'walking':
        y = Math.abs(Math.sin(t * 9)) * 0.05 * calm;
        rz = Math.sin(t * 9) * 0.06 * calm;
        wag = 3.5;
        break;
      case 'carryParcel':
        // little lift: crouch, rise, settle
        y = Math.sin(Math.min(1, s / 1.1) * Math.PI) * 0.12 * calm;
        sy += s < 0.15 ? -0.08 * calm : 0;
        rx = -0.05;
        wag = 4;
        break;
      case 'pushParcel':
        rx = 0.14 * Math.sin(Math.min(1, s / 1.2) * Math.PI);
        y = Math.abs(Math.sin(s * 10)) * 0.02 * calm;
        break;
      case 'happyJump': {
        const p = Math.min(1, s / 0.9);
        y = Math.sin(p * Math.PI) * 0.35 * calm;
        const squash = p < 0.12 || p > 0.88 ? 0.1 : -0.05;
        sy += squash * calm;
        sxz -= squash * 0.5 * calm;
        wag = 6;
        break;
      }
      case 'celebrate': {
        const k = s % 1.1;
        y = Math.sin(Math.min(1, k / 0.75) * Math.PI) * 0.28 * calm;
        rz = Math.sin(s * 3) * 0.06 * calm;
        wag = 7;
        break;
      }
    }

    this.yaw += (this.yawTarget - this.yaw) * Math.min(1, dt * 6);
    this.pivot.position.y = y;
    this.pivot.rotation.set(rx, this.yaw, rz);
    this.pivot.scale.set(sxz, sy, sxz);
    if (this.tailUniform) this.tailUniform.value += dt * wag * (this.reduced ? 0.25 : 1);
  }

  dispose(): void {
    for (const m of this.shaded) m.dispose();
    if (this.ownsGeometry) this.model.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
  }
}

function ease(x: number): number {
  return x * x * (3 - 2 * x);
}

/** Normalised character sizes shared by menu + gameplay (units = parcel widths). */
export const GIRL_HEIGHT = 2.5;
export const CAT_HEIGHT = 1.55;
/** Cat tail region in raw orange-cat.glb space (y 0..1 up, +z front; tail sits behind, low). */
export const CAT_TAIL = { z: -0.1, top: 0.47, amp: 0.06 };
/** Vertex re-poses that lower the authored T-pose arms (rigging pending, see spec). */
export const GIRL_POSE: ArmPose = { shoulderX: 0.136, shoulderY: 0.561, minY: 0.45, maxY: 0.61, minZ: -0.059, radians: 1.04 };
export const CAT_POSE: ArmPose = { shoulderX: 0.205, shoulderY: 0.51, minY: 0.38, maxY: 0.58, minZ: -0.1, radians: 0.7 };
