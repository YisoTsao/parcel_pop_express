/**
 * Tiny synthesized SFX (no external assets). Unlocked on first user gesture;
 * any failure is swallowed so audio can never block play (TEST_PLAN U10).
 */
type Sfx = 'shift' | 'pop' | 'combo' | 'land' | 'win' | 'lose' | 'tap' | 'stamp' | 'thud' | 'honk' | 'whoosh';

/** Major-pentatonic ladder (C5…E7): every chain step climbs one degree, so a long chain audibly "goes up". */
export const CHAIN_SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349, 2637];

/** Pitch of the first note for chain step n (1-based). Pure; unit-tested. */
export function chainPitch(n: number): number {
  return CHAIN_SCALE[Math.min(CHAIN_SCALE.length - 1, Math.max(0, n - 1))]!;
}

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

export function unlockAudio(): void {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, when = 0, slideTo?: number): void {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export function playSfx(name: Sfx, level = 1): void {
  if (!enabled || !ctx || ctx.state !== 'running') return;
  try {
    switch (name) {
      case 'tap':
        tone(660, 0.05, 'sine', 0.05);
        break;
      case 'shift':
        tone(300, 0.12, 'triangle', 0.08, 0, 420);
        break;
      case 'pop': {
        // one clear: a short pluck on the chain's scale degree
        const f = chainPitch(level);
        tone(f, 0.14, 'sine', 0.12, 0, f * 1.5);
        break;
      }
      case 'combo': {
        // rising arpeggio starting one degree higher per chain step; longer and fuller from x3
        const n = Math.max(1, level);
        const notes = n >= 4 ? [0, 2, 4, 5] : n >= 3 ? [0, 2, 4] : [0, 2];
        notes.forEach((k, i) => tone(chainPitch(n + k), 0.12 + 0.03 * Math.min(n, 4), 'triangle', 0.08 + 0.01 * Math.min(n, 4), i * 0.055));
        if (n >= 3) tone(chainPitch(n) / 2, 0.22, 'sine', 0.06, 0);
        break;
      }
      case 'stamp':
        tone(140, 0.06, 'square', 0.05, 0, 70);
        break;
      case 'thud':
        tone(220, 0.09, 'sine', 0.07, 0, 110);
        break;
      case 'whoosh':
        tone(900, 0.18, 'sawtooth', 0.015, 0, 300);
        break;
      case 'honk':
        tone(392, 0.16, 'square', 0.04);
        tone(494, 0.16, 'square', 0.035);
        tone(392, 0.22, 'square', 0.04, 0.22);
        tone(494, 0.22, 'square', 0.035, 0.22);
        break;
      case 'land':
        tone(180, 0.08, 'sine', 0.06, 0, 120);
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.1, i * 0.1));
        break;
      case 'lose':
        [392, 330, 262].forEach((f, i) => tone(f, 0.25, 'sine', 0.08, i * 0.14));
        break;
    }
  } catch {
    /* ignore */
  }
}
