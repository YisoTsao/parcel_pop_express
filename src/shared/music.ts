/**
 * Background music (docs/PROJECT_STATUS.md §音訊). One looping track through an <audio> element (streamed,
 * not decoded into memory), faded with a small rAF tween. Never blocks play: every call is
 * guarded, playback only starts after a user gesture (browser autoplay rules), pauses while
 * the tab is hidden, and ducks under the win / lose jingles.
 */
import { isPlatformMuted, onPlatformMute } from './platform';

/**
 * "Space Jazz" Kevin MacLeod (incompetech.com), CC BY 4.0 — credit shown in Settings and CREDITS.md.
 * Re-encoded to 96 kbps. Set to null to ship without music (nothing is downloaded then).
 */
const TRACK: string | null = 'audio/space-jazz.mp3';

export const HAS_MUSIC = TRACK !== null;
/** Menu a bit louder; gameplay quieter so it never covers the sound effects. */
const LEVEL = { menu: 0.42, play: 0.28 } as const;

class Music {
  private el: HTMLAudioElement | null = null;
  private enabled = true;
  private volume = 1;
  private gain: GainNode | null = null;
  private unlocked = false;
  private scene: keyof typeof LEVEL = 'menu';
  private duckUntil = 0;
  private vol = 0;
  private raf = 0;

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.sync();
  }

  setVolume(value: number): void {
    this.volume = value;
    this.sync();
  }

  /** Call from the first pointer / key gesture. */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.sync();
  }

  setScene(scene: keyof typeof LEVEL): void {
    this.scene = scene;
    this.sync();
  }

  /** Stop immediately (page going away); the next sync() fades back in. */
  pause(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.vol = 0;
    this.el?.pause();
    if (this.gain) this.gain.gain.value = 0;
  }

  /** Lower the music for a short jingle. */
  duck(seconds: number): void {
    this.duckUntil = performance.now() + seconds * 1000;
    this.sync();
  }

  private audio(): HTMLAudioElement | null {
    if (this.el || !TRACK) return this.el;
    try {
      const a = new Audio(TRACK);
      a.loop = true;
      a.preload = 'auto';
      a.volume = 0;
      this.el = a;
      // Media element volume is fixed on iOS. Route it through a Web Audio gain when available.
      const AudioClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioClass) {
        const context = new AudioClass();
        const gain = context.createGain();
        gain.gain.value = 0;
        context.createMediaElementSource(a).connect(gain).connect(context.destination);
        a.volume = 1;
        this.gain = gain;
      }
    } catch {
      // If Web Audio is unavailable, keep the element and use its own volume control.
    }
    return this.el;
  }

  private target(): number {
    if (!TRACK || !this.enabled || isPlatformMuted() || !this.unlocked || (typeof document !== 'undefined' && document.hidden)) return 0;
    return this.volume * LEVEL[this.scene] * (performance.now() < this.duckUntil ? 0.3 : 1);
  }

  /** Fade toward the current target volume; play/pause at the ends. */
  sync(): void {
    if (typeof window === 'undefined') return;
    // Hidden tab / backgrounded app: stop right away. The fade below runs on requestAnimationFrame,
    // which browsers freeze in background tabs, so a fade-out would never reach pause().
    if (document.hidden) return this.pause();
    const want = this.target();
    if (want > 0) {
      const a = this.audio();
      if (this.gain?.context.state === 'suspended') void (this.gain.context as AudioContext).resume().catch(() => undefined);
      if (a && a.paused) void a.play().catch(() => undefined);
    }
    if (this.raf) return;
    const step = () => {
      this.raf = 0;
      const a = this.el;
      if (!a) return;
      const goal = this.target();
      this.vol += Math.sign(goal - this.vol) * Math.min(Math.abs(goal - this.vol), 0.02);
      try {
        if (this.gain) this.gain.gain.value = this.vol;
        else a.volume = this.vol;
      } catch {
        /* iOS: volume is read-only; on/off still works through play/pause */
      }
      if (goal === 0 && this.vol <= 0.001) {
        a.pause();
        return;
      }
      if (Math.abs(goal - this.vol) > 0.001 || performance.now() < this.duckUntil) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
}

export const music = new Music();
onPlatformMute(() => music.sync());

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => music.sync());
  // iOS Safari / bfcache: pagehide can fire without a visibilitychange
  window.addEventListener('pagehide', () => music.pause());
  window.addEventListener('pageshow', () => music.sync());
  const first = () => {
    music.unlock();
    window.removeEventListener('pointerdown', first);
    window.removeEventListener('keydown', first);
  };
  window.addEventListener('pointerdown', first);
  window.addEventListener('keydown', first);
}
