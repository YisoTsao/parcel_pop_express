import { isPlatformMuted, onPlatformMute } from './platform';

export const HAS_MUSIC = true;
const LEVEL = { menu: .38, cottage: .32, play: .25 };
type Scene = keyof typeof LEVEL;
type Voice = { scene: Scene; source: AudioBufferSourceNode; gain: GainNode };

/** Decode on demand after a gesture. Buffer looping uses the audio clock, even under render load. */
class Music {
  private ctx?: AudioContext;
  private output?: GainNode;
  private active?: Voice;
  private buffers = new Map<Scene, Promise<AudioBuffer>>();
  private scene: Scene = 'menu';
  private enabled = true;
  private volume = 1;
  private duckUntil = 0;
  private restore?: number;
  private hidden = false;

  setEnabled(on: boolean) { this.enabled = on; this.sync(); }
  setVolume(value: number) { this.volume = value; this.sync(); }
  setScene(scene: Scene) { this.scene = scene; this.sync(); }

  unlock() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        const output = ctx.createGain();
        output.gain.value = 0;
        output.connect(ctx.destination);
        this.ctx = ctx;
        this.output = output;
      } catch { return; }
    }
    if (this.ctx.state !== 'running' || !this.active) this.sync();
  }

  duck(seconds: number) {
    if (typeof window === 'undefined') return;
    this.duckUntil = Math.max(this.duckUntil, performance.now() + seconds * 1000);
    window.clearTimeout(this.restore);
    this.restore = window.setTimeout(() => this.sync(), this.duckUntil - performance.now() + 10);
    this.sync();
  }

  pageHidden(hidden: boolean) { this.hidden = hidden; this.sync(); }

  private async decode(scene: Scene, ctx: AudioContext) {
    for (const ext of ['ogg', 'mp3']) {
      try {
        const response = await fetch('audio/' + scene + '.' + ext);
        if (response.ok) return await ctx.decodeAudioData(await response.arrayBuffer());
      } catch { /* Older Safari cannot decode Vorbis. */ }
    }
    throw new Error('Cannot decode ' + scene);
  }

  private audible() {
    return !document.hidden && !this.hidden && this.enabled && !isPlatformMuted() && this.volume > 0;
  }

  sync() {
    const ctx = this.ctx, output = this.output;
    if (!ctx || !output) return;
    const now = ctx.currentTime;
    output.gain.cancelScheduledValues(now);
    if (!this.audible()) {
      output.gain.value = 0;
      void ctx.suspend().catch(() => {});
      return;
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    output.gain.setTargetAtTime(this.volume * (performance.now() < this.duckUntil ? .56 : 1), now, .025);
    const scene = this.scene;
    if (scene === this.active?.scene) return;
    const buffer = this.buffers.get(scene) ?? this.decode(scene, ctx);
    this.buffers.set(scene, buffer);
    void buffer.then(decoded => {
      if (!this.audible() || this.scene !== scene || this.active?.scene === scene) return;
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = decoded;
      source.loop = true;
      source.connect(gain).connect(output);
      const start = ctx.currentTime, end = start + .7;
      gain.gain.setValueAtTime(0, start).linearRampToValueAtTime(LEVEL[scene], end);
      source.start(start);
      const old = this.active;
      if (old) {
        const level = old.gain.gain.value;
        old.gain.gain.cancelScheduledValues(start);
        old.gain.gain.setValueAtTime(level, start).linearRampToValueAtTime(0, end);
        old.source.stop(end);
      }
      this.active = { scene, source, gain };
    }).catch(() => this.buffers.delete(scene));
  }
}

export const music = new Music();
onPlatformMute(() => music.sync());
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => music.sync());
  window.addEventListener('pagehide', () => music.pageHidden(true));
  window.addEventListener('pageshow', () => music.pageHidden(false));
  // Retry a suspended context on subsequent gestures, including touch release on iOS.
  for (const event of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(event, () => music.unlock());
}
