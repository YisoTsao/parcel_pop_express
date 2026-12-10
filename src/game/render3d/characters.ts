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
export type CatState = 'idle' | 'greeting' | 'sitting' | 'walking' | 'carryParcel' | 'pushParcel' | 'happyJump' | 'celebrate';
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
  greeting: { priority: 2, duration: 2.6, cooldown: 4 },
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
  /** D109: false = greet by waving in place (no hop), e.g. the menu diorama. Default true. */
  greetingHop?: boolean;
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
  private readonly greetingHop: boolean;
  private readonly pose: ArmPose | null;
  /** Arm angles about the shoulders (rad): pose.radians = resting, 0 = T-pose, < 0 = raised. */
  private readonly armL = { value: 0 };
  private readonly armR = { value: 0 };
  /** Forward pitch of each arm about the shoulder (rad): 0 = none, π/2 = straight ahead, π = up. */
  private readonly armFL = { value: 0 };
  private readonly armFR = { value: 0 };
  private readonly shaded: THREE.Material[] = [];
  /** Facing (radians around Y) the character returns to; pointing turns toward `lookAt`. */
  facing = 0;
  lookAt = 0;

  constructor(source: THREE.Object3D, opts: CharacterOptions) {
    this.root.name = opts.name;
    // Arms are posed on the GPU (no rig): the authored T-pose geometry stays shared with the
    // GLB cache and each arm rotates about its shoulder by a per-frame uniform angle.
    this.model = groundedModel(source, null);
    this.ownsGeometry = false;
    this.pose = opts.pose ?? null;
    this.greetingHop = opts.greetingHop ?? true;
    if (this.pose) this.armL.value = this.armR.value = this.pose.radians;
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

    if (opts.tail || this.pose) {
      const u = { value: 0 };
      this.tailUniform = opts.tail ? u : null;
      let minZ = 0;
      this.model.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.computeBoundingBox();
          minZ = Math.min(minZ, o.geometry.boundingBox!.min.z);
        }
      });
      const p = this.pose;
      const f = (n: number) => n.toFixed(4);
      // shared arm test + rotation (raw GLB space: y 0..1 up, +z front)
      const armHead = p
        ? `float aReach = abs(position.x) - ${f(p.shoulderX)};
           bool isArm = aReach > 0.0 && position.y > ${f(p.minY)} && position.y < ${f(p.maxY)} && position.z >= ${f(p.minZ)};
           float aDir = sign(position.x);
           float aAng = (aDir > 0.0 ? uArmR : uArmL) * smoothstep(0.0, 0.08, max(aReach, 0.0));
           float aC = cos(aAng); float aS = sin(aAng);
           float aF = (aDir > 0.0 ? uArmFR : uArmFL) * smoothstep(0.0, 0.08, max(aReach, 0.0));
           float aFC = cos(aF); float aFS = sin(aF);`
        : '';
      const armPos = p
        ? `if (isArm) { float dy = position.y - ${f(p.shoulderY)};
             transformed.x = aDir * (${f(p.shoulderX)} + aReach * aC + dy * aS);
             transformed.y = ${f(p.shoulderY)} + dy * aC - aReach * aS;
             float fy = transformed.y - ${f(p.shoulderY)}; float fz = transformed.z;
             transformed.y = ${f(p.shoulderY)} + fy * aFC + fz * aFS;
             transformed.z = fz * aFC - fy * aFS; }`
        : '';
      const armNormal = p ? `if (isArm) { vec3 n0 = objectNormal; objectNormal.x = n0.x * aC + aDir * n0.y * aS; objectNormal.y = n0.y * aC - aDir * n0.x * aS;
             vec3 n1 = objectNormal; objectNormal.y = n1.y * aFC + n1.z * aFS; objectNormal.z = n1.z * aFC - n1.y * aFS; }` : '';
      const tail = opts.tail
        ? `{ float tz = ${f(opts.tail.z)};
             float span = max(0.0001, tz - (${f(minZ)}));
             float k = clamp((tz - position.z) / span, 0.0, 1.0) * (1.0 - smoothstep(${f(opts.tail.top)} - 0.06, ${f(opts.tail.top)}, position.y));
             transformed.x += sin(uTail - k * 1.6) * ${f(opts.tail.amp)} * k * k; }`
        : '';
      this.model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const m = (o.material as THREE.Material).clone();
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uTail = u;
          sh.uniforms.uArmL = this.armL;
          sh.uniforms.uArmR = this.armR;
          sh.uniforms.uArmFL = this.armFL;
          sh.uniforms.uArmFR = this.armFR;
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform float uTail;\nuniform float uArmL;\nuniform float uArmR;\nuniform float uArmFL;\nuniform float uArmFR;')
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${armHead}\n${armNormal}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>\n${armPos}\n${tail}`);
        };
        m.customProgramCacheKey = () => `char-${opts.name}`;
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
    const rest = this.pose?.radians ?? 0;
    let armL = rest;
    let armR = rest;
    const armFL = 0;
    let armFR = 0;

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
        // happy hop-hop while waving one raised arm (arm via the GPU shoulder rotation)
        const fade = Math.max(0, 1 - Math.max(0, s - 2.1) / 0.5);
        if (this.greetingHop) {
          const hop = Math.abs(Math.sin(s * 5.6));
          y = hop * 0.18 * calm * fade;
          sy += (hop < 0.25 ? -0.06 : 0.02) * calm * fade;
        }
        rz = Math.sin(s * (this.greetingHop ? 5.6 : 2.8)) * (this.greetingHop ? 0.04 : 0.03) * calm * fade;
        if (this.greetingHop) {
          armR = rest + (-1.15 - rest) * Math.min(1, s * 5) * fade + Math.sin(s * 13) * 0.42 * calm * fade;
          armL = rest - 0.35 * fade;
        } else {
          // calm wave: the arm swings down to the side, then up in front of her (forward-high),
          // and the raised hand sways left-right
          const lift = ease(Math.min(1, s * 2.6)) * fade;
          armR = rest + (1.2 - rest) * lift + Math.sin(s * 9) * 0.3 * calm * lift;
          armFR = 2.35 * lift;
        }
        wag = 6;
        break;
      }
      case 'pointing':
        this.yawTarget = this.lookAt;
        rx = 0.08 * Math.min(1, s * 4);
        armR = rest * (1 - Math.min(1, s * 4)) + 0.05;
        y = Math.max(0, Math.sin(s * 8)) * 0.02 * calm;
        break;
      case 'worried':
        rz = Math.sin(s * 22) * 0.035 * calm * Math.max(0, 1 - s / 1.2);
        rx = -0.06;
        sy -= 0.03;
        armL = armR = Math.min(1.4, rest + 0.25);
        break;
      case 'walking':
        y = Math.abs(Math.sin(t * 9)) * 0.05 * calm;
        rz = Math.sin(t * 9) * 0.06 * calm;
        armL = rest + Math.sin(t * 9) * 0.18 * calm;
        armR = rest - Math.sin(t * 9) * 0.18 * calm;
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
        armL = armR = rest + (-0.55 - rest) * Math.sin(p * Math.PI);
        wag = 6;
        break;
      }
      case 'celebrate': {
        const k = s % 1.1;
        y = Math.sin(Math.min(1, k / 0.75) * Math.PI) * 0.28 * calm;
        rz = Math.sin(s * 3) * 0.06 * calm;
        armL = -0.7 + Math.sin(s * 8) * 0.3 * calm;
        armR = -0.7 - Math.sin(s * 8) * 0.3 * calm;
        wag = 7;
        break;
      }
    }

    this.yaw += (this.yawTarget - this.yaw) * Math.min(1, dt * 6);
    const ka = Math.min(1, dt * 14);
    this.armL.value += (armL - this.armL.value) * ka;
    this.armR.value += (armR - this.armR.value) * ka;
    this.armFL.value += (armFL - this.armFL.value) * ka;
    this.armFR.value += (armFR - this.armFR.value) * ka;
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
