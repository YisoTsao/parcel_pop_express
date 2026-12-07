import { AnimationMixer, LoopOnce, LoopRepeat, type AnimationAction, type AnimationClip, type Object3D } from 'three';

export const CAT_CLIPS = ['Idle', 'Walk', 'SitDown', 'SitLoop', 'LieDown', 'SleepLoop', 'WakeUp', 'Eat', 'Happy'] as const;
type Clip = typeof CAT_CLIPS[number];
export type CatActivity = 'idle' | 'walking' | 'sitting' | 'sleeping' | 'eating' | 'happy' | 'playing';
const loops = new Set<Clip>(['Idle', 'Walk', 'SitLoop', 'SleepLoop']);
const rest = { idle: 'Idle', walking: 'Walk', sitting: 'SitLoop', sleeping: 'SleepLoop', eating: 'SitLoop', happy: 'Idle', playing: 'Idle' } as const;

export class CatAnimation {
  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<Clip, AnimationAction>();
  private active: Clip = 'Idle';
  private activity: CatActivity = 'idle';
  private complete = false;
  private reduced = false;
  private walkRate = 1;

  constructor(scene: Object3D, clips: AnimationClip[]) {
    this.mixer = new AnimationMixer(scene);
    for (const name of CAT_CLIPS) {
      const clip = clips.find(candidate => candidate.name === name);
      if (!clip) throw new Error(`CAT_MASTER_RIG is missing ${name}`);
      const action = this.mixer.clipAction(clip);
      action.setLoop(loops.has(name) ? LoopRepeat : LoopOnce, loops.has(name) ? Infinity : 1);
      action.clampWhenFinished = !loops.has(name);
      this.actions.set(name, action);
    }
    this.mixer.addEventListener('finished', this.onFinished);
    this.actions.get('Idle')!.play();
    this.mixer.update(0);
  }

  get clip() { return this.active; }

  setWalkRate(rate: number) {
    this.walkRate = rate;
    this.actions.get('Walk')!.setEffectiveTimeScale(rate);
  }

  private readonly onFinished = ({ action }: { action: AnimationAction }) => {
    if (action === this.actions.get(this.active)) this.complete = true;
  };

  setReducedMotion(reduced: boolean) {
    if (reduced === this.reduced) return;
    this.reduced = reduced;
    if (reduced) this.play(rest[this.activity], true);
  }

  request(activity: CatActivity) {
    this.activity = activity;
    if (this.reduced) {
      this.play(rest[activity], true);
      return;
    }
    if (loops.has(this.active)) this.advance();
  }

  private play(next: Clip, immediate = false) {
    if (next === this.active && !immediate) return;
    const previous = this.actions.get(this.active)!;
    const action = this.actions.get(next)!;
    this.active = next;
    if (immediate) this.mixer.stopAllAction();
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(next === 'Walk' ? this.walkRate : 1).play();
    if (!immediate) action.crossFadeFrom(previous, .15, false);
    this.mixer.update(0);
  }

  private advance() {
    const current = this.active;
    if (current === 'SitDown') {
      this.play('SitLoop');
      return;
    }
    if (current === 'LieDown') {
      this.play(this.activity === 'sleeping' ? 'SleepLoop' : 'WakeUp');
      return;
    }
    if (current === 'WakeUp' || current === 'Happy') {
      if (current === 'Happy' && (this.activity === 'happy' || this.activity === 'playing')) this.activity = 'idle';
      this.play('Idle');
      return;
    }
    if (current === 'Eat') {
      if (this.activity === 'eating') this.activity = 'sitting';
      this.play('SitLoop');
      return;
    }
    if (current === 'SleepLoop' && this.activity !== 'sleeping') {
      this.play('WakeUp');
    } else if (current === 'SitLoop' && this.activity === 'sleeping') {
      this.play('LieDown');
    } else if (current === 'SitLoop' && this.activity === 'eating') {
      this.play('Eat');
    } else if ((this.activity === 'sitting' || this.activity === 'sleeping' || this.activity === 'eating') && current !== 'SitLoop') {
      if (current !== 'SleepLoop') this.play('SitDown');
    } else if (this.activity === 'happy' || this.activity === 'playing') {
      this.play('Happy');
    } else {
      this.play(rest[this.activity]);
    }
  }

  update(dt: number) {
    if (this.reduced) return;
    this.mixer.update(dt);
    if (this.complete || loops.has(this.active)) {
      this.complete = false;
      this.advance();
    }
  }

  dispose() {
    this.mixer.removeEventListener('finished', this.onFinished);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
