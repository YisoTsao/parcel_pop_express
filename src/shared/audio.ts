/**
 * Synthesized "handcrafted" SFX (no external assets): marimba / music-box tones for rewards,
 * filtered noise for paper, cardboard, wood and rubber stamps. Unlocked on first user gesture;
 * any failure is swallowed so audio can never block play (TEST_PLAN U10).
 */
import { music } from './music';
import { isPlatformMuted } from './platform';

type Sfx = 'shift' | 'pop' | 'combo' | 'land' | 'win' | 'lose' | 'tap' | 'stamp' | 'thud' | 'honk' | 'whoosh';

/** Major-pentatonic ladder (C5…E7): every chain step climbs one degree, so a long chain audibly "goes up". */
export const CHAIN_SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637];

/** Pitch of the first note for chain step n (1-based). Pure; unit-tested. */
export function chainPitch(n: number): number {
  return CHAIN_SCALE[Math.min(CHAIN_SCALE.length - 1, Math.max(0, n - 1))]!;
}

let ctx: AudioContext | null = null;
let bus: AudioNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let enabled = true;
let volume = 1;
let output: GainNode | null = null;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
  setSoundVolume(volume);
}

export function setSoundVolume(value: number): void {
  volume = value;
  if (output) output.gain.value = enabled ? volume * 0.9 : 0;
}

/** Master bus: gentle compressor so stacked chain sounds never clip. */
function master(c: AudioContext): AudioNode {
  if (bus) return bus;
  const comp = c.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.knee.value = 12;
  comp.ratio.value = 4;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;
  const g = c.createGain();
  output = g;
  setSoundVolume(volume);
  comp.connect(g).connect(c.destination);
  bus = comp;
  return bus;
}

// Sound effects share one AudioContext: suspend it while the page is hidden so nothing keeps
// sounding (or holding the audio session) in the background, and resume on return.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend().catch(() => undefined);
    else void ctx.resume().catch(() => undefined);
  });
}

export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      bus = null;
      master(ctx);
      // 1 s of white noise (fixed-seed xorshift), reused by every paper / wood / stamp sound
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let seed = 0x9e3779b9;
      for (let i = 0; i < d.length; i++) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        d[i] = ((seed >>> 0) / 4294967296) * 2 - 1;
      }
    }
    if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** Pitched voice: fast attack, exponential decay, optional pitch slide and low-pass. */
function tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number, lowpass?: number): void {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out: AudioNode = o.connect(g);
  if (lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    out = out.connect(f);
  }
  out.connect(master(ctx));
  o.start(t);
  o.stop(t + dur + 0.03);
}

/** Filtered noise burst: paper rustle, cardboard slide, wood knock, stamp thump. */
function noise(dur: number, gain: number, when: number, filter: BiquadFilterType, freq: number, q = 1, freqTo?: number, attack = 0.004): void {
  if (!ctx || !noiseBuf) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.setValueAtTime(freq, t);
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master(ctx));
  // start somewhere inside the buffer so repeats don't sound identical (audio only, not rules)
  src.start(t, (ctx.currentTime * 7.31) % 0.5);
  src.stop(t + dur + 0.03);
}

/** Wooden marimba bar: fundamental + quickly fading 4th partial + soft mallet click. */
function marimba(freq: number, gain: number, when = 0, dur = 0.35): void {
  tone(freq, dur, 'sine', gain, when);
  tone(freq * 3.98, dur * 0.22, 'sine', gain * 0.35, when);
  noise(0.018, gain * 0.25, when, 'bandpass', Math.min(6000, freq * 4), 2);
}

/** Music-box / glockenspiel sparkle (bright, long, quiet). */
function glock(freq: number, gain: number, when = 0): void {
  tone(freq, 0.6, 'sine', gain, when);
  tone(freq * 2.76, 0.25, 'sine', gain * 0.3, when);
}

export function playSfx(name: Sfx, level = 1): void {
  if (!enabled || isPlatformMuted() || !ctx || ctx.state !== 'running') return;
  try {
    switch (name) {
      case 'tap':
        // soft wooden tick (selecting a row)
        noise(0.03, 0.05, 0, 'bandpass', 2400, 3);
        tone(1320, 0.04, 'sine', 0.02);
        break;
      case 'shift':
        // cardboard boxes sliding along the belt, ending in a small wooden knock
        noise(0.16, 0.07, 0, 'bandpass', 700, 0.9, 1500, 0.03);
        tone(230, 0.06, 'triangle', 0.05, 0.13, 180);
        noise(0.03, 0.04, 0.13, 'bandpass', 1800, 2);
        break;
      case 'pop': {
        // one clear: paper puff + a marimba note on the chain's scale degree
        const f = chainPitch(level);
        noise(0.09, 0.05, 0, 'highpass', 2500, 0.7, 5000);
        marimba(f, 0.11);
        break;
      }
      case 'combo': {
        // marimba run, one degree higher per chain step; from x3 a low wood drum + music-box sparkle
        const n = Math.max(1, level);
        const notes = n >= 4 ? [0, 2, 4, 5] : n >= 3 ? [0, 2, 4] : [0, 2];
        notes.forEach((k, i) => marimba(chainPitch(n + k), 0.085 + 0.008 * Math.min(n, 4), i * 0.06));
        if (n >= 3) {
          tone(chainPitch(n) / 4, 0.28, 'sine', 0.09, 0, chainPitch(n) / 5);
          glock(chainPitch(n + 5), 0.035, notes.length * 0.06);
        }
        break;
      }
      case 'stamp':
        // rubber stamp: dull thump + papery slap
        tone(120, 0.09, 'sine', 0.12, 0, 60);
        noise(0.06, 0.08, 0, 'lowpass', 900, 0.8);
        noise(0.035, 0.04, 0.005, 'bandpass', 3200, 1.2);
        break;
      case 'thud':
        // a parcel lands in the truck bed: cardboard box drop
        tone(150, 0.12, 'sine', 0.1, 0, 85);
        noise(0.1, 0.07, 0, 'lowpass', 600, 0.7, 250);
        break;
      case 'land':
        // boxes settling after gravity: light wooden tock
        tone(260, 0.05, 'triangle', 0.045, 0, 200);
        noise(0.025, 0.035, 0, 'bandpass', 1500, 2);
        break;
      case 'whoosh':
        noise(0.28, 0.05, 0, 'bandpass', 400, 1.2, 2200, 0.08);
        break;
      case 'honk':
        // friendly toy-truck horn: "ba-beep" through a soft low-pass
        for (const [w, d] of [[0, 0.13], [0.17, 0.24]] as const) {
          tone(370, d, 'sawtooth', 0.035, w, 360, 1600);
          tone(466, d, 'sawtooth', 0.03, w, 455, 1600);
        }
        break;
      case 'win':
        music.duck(3.5);
        // marimba arpeggio up + music-box sparkle + warm low note
        [523, 659, 784, 1047].forEach((f, i) => marimba(f, 0.1, i * 0.09, 0.45));
        glock(1568, 0.045, 0.36);
        glock(2093, 0.035, 0.46);
        tone(262, 0.7, 'triangle', 0.05, 0.36, undefined, 900);
        break;
      case 'lose':
        music.duck(3);
        // gentle descending notes, muffled (not a buzzer)
        [392, 330, 294, 262].forEach((f, i) => tone(f, 0.38, 'sine', 0.075, i * 0.15, undefined, 1200));
        break;
    }
  } catch {
    /* ignore */
  }
}
