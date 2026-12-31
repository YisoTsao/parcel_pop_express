import type { Color, Pos, Progress, Special } from '../engine';
import type { PieceGrid, TimelineStep } from '../render3d/timelineModel';
import { buzz } from '../../shared/haptics';
import { playSfx } from '../../shared/audio';
import { cloneProgress } from '../engine';

/**
 * Plays one committed turn on the 2D board, step by step, from the same timeline the 3D board uses
 * (render3d/timelineModel). It animates DOM elements only; what happens in each step comes from the engine events.
 */
export interface Stage2D {
  cell: number;
  width: number;
  height: number;
  reduced: boolean;
  /** Px offset the dragged line is resting at when the turn starts. */
  startOffset: number;
  piece(id: number): HTMLElement | undefined;
  fx: HTMLElement;
  /** Shows the board after a step (synchronously). */
  commit(grid: PieceGrid): void;
}

export interface Hooks2D {
  onShift(): void;
  onProgress(p: Progress): void;
  onCombo(n: number): void;
  /** One colour's cleared parcels this round, with the middle of the group in board pixels. */
  onCleared(color: Color, n: number, x: number, y: number): void;
}

const SHIFT_MS = 150;
const REMOVE_MS = 190;
const FALL_MS = 170;
/** Same pacing budget as the 3D board: a turn settles in ~2.6 s, chains of 6+ rounds in ~4.2 s. */
const BUDGET_MS = 2600;
const LONG_BUDGET_MS = 4200;

export class Player2D {
  private speed = 1;
  private alive = true;
  private waits = new Set<{ done: () => void; end: number; timer: number }>();
  private anims = new Set<Animation>();

  constructor(private readonly stage: Stage2D) {}

  /** A tap while the turn plays (§5.2): the rest runs at 6× speed. The result is already decided. */
  fastForward(): void {
    if (this.speed !== 1) return;
    this.speed = 6;
    for (const a of this.anims) a.updatePlaybackRate(this.speed);
    for (const w of this.waits) {
      clearTimeout(w.timer);
      w.timer = window.setTimeout(w.done, Math.max(0, w.end - performance.now()) / this.speed);
    }
  }

  cancel(): void {
    this.alive = false;
    for (const w of this.waits) { clearTimeout(w.timer); w.done(); }
    this.clear();
    this.stage.fx.replaceChildren();
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const w = { done: () => { this.waits.delete(w); resolve(); }, end: performance.now() + ms, timer: 0 };
      w.timer = window.setTimeout(w.done, ms / this.speed);
      this.waits.add(w);
    });
  }

  private animate(el: HTMLElement | undefined, frames: Keyframe[], duration: number, easing = 'cubic-bezier(.2,.8,.3,1)', delay = 0): void {
    if (!el || typeof el.animate !== 'function') return;
    const a = el.animate(frames, { duration: Math.max(1, duration), easing, delay, fill: 'both' });
    a.updatePlaybackRate(this.speed);
    this.anims.add(a);
  }

  /** Drop finished animations once the real positions are committed. */
  private clear(): void {
    for (const a of this.anims) a.cancel();
    this.anims.clear();
  }

  private at = (p: Pos) => `translate(${p.c * this.stage.cell}px, ${p.r * this.stage.cell}px)`;

  /** A short-lived decoration (blast streak, ring, flying parcel). It never holds the turn up. */
  private spark(className: string, style: Partial<CSSStyleDeclaration>, frames: Keyframe[], duration: number, content?: Node): void {
    if (this.stage.reduced) return;
    const el = document.createElement('div');
    el.className = className;
    Object.assign(el.style, style);
    if (content) el.append(content);
    this.stage.fx.append(el);
    const a = el.animate(frames, { duration, easing: 'cubic-bezier(.4,0,.3,1)', fill: 'both' });
    a.updatePlaybackRate(this.speed);
    a.onfinish = () => el.remove();
  }

  async play(steps: TimelineStep[], grids: PieceGrid[], start: Progress, hooks: Hooks2D): Promise<boolean> {
    const { stage } = this;
    const running = cloneProgress(start);
    const rounds = steps.filter((s) => s.kind === 'remove').length;
    const budget = rounds >= 6 ? LONG_BUDGET_MS : BUDGET_MS;
    const t0 = performance.now();
    let round = 0;
    let pace = 1;
    const ms = (base: number) => base * pace;
    for (const [i, step] of steps.entries()) {
      if (!this.alive) return false;
      let settle = true;
      switch (step.kind) {
        case 'shift':
        case 'conveyor': {
          if (step.kind === 'shift') hooks.onShift();
          else await this.wait(ms(100));
          const belts = step.kind === 'shift' ? [step] : step.belts;
          for (const [b, belt] of belts.entries()) {
            playSfx('shift');
            const row = belt.move.line === 'row';
            const back = belt.move.direction === 'left' || belt.move.direction === 'up';
            const lead = step.kind === 'shift' ? stage.startOffset : 0;
            const shifted = (p: Pos, cells: number, px = 0) => row
              ? `translate(${(p.c + cells) * stage.cell + px}px, ${p.r * stage.cell}px)`
              : `translate(${p.c * stage.cell}px, ${(p.r + cells) * stage.cell + px}px)`;
            const D = stage.reduced ? 60 : SHIFT_MS;
            for (const s of belt.slides) {
              const el = stage.piece(s.id);
              const out = back ? -1 : 1;
              // the wrapping parcel leaves one edge and comes back in at the other: the line is a loop
              if (s.wrap) this.animate(el, [
                { transform: shifted(s.from, 0, lead), offset: 0 }, { transform: shifted(s.from, out), offset: 0.5 },
                { transform: shifted(s.to, -out), offset: 0.5 }, { transform: this.at(s.to), offset: 1 },
              ], D, 'linear');
              else this.animate(el, [{ transform: shifted(s.from, 0, lead) }, { transform: this.at(s.to) }], D);
            }
            await this.wait(D);
            // several belts in one step chain from each other's end position (fill: both keeps them there)
            if (b < belts.length - 1 && !this.alive) return false;
          }
          break;
        }
        case 'remove': {
          round++;
          // later rounds speed up, and every round gets a fair share of the remaining time budget
          const decay = Math.max(0.45, 0.82 ** Math.max(0, step.cascadeIndex - 1));
          const fit = (budget - (performance.now() - t0)) / ((rounds - round + 1) * (REMOVE_MS + FALL_MS));
          pace = Math.max(0.12, Math.min(decay, fit));
          this.remove(step, ms(stage.reduced ? 90 : REMOVE_MS), hooks);
          await this.wait(ms(stage.reduced ? 90 : REMOVE_MS));
          for (const p of step.removed) if (p.tile.kind === 'parcel') running.collected[p.tile.color]++;
          running.cratesCleared += step.crateHits.filter((h) => h.hp <= 0).length;
          running.iceBroken += step.thawed.length;
          running.locksOpened += step.unlocked.length;
          if (this.alive) hooks.onProgress(cloneProgress(running));
          break;
        }
        case 'fall':
          // parcels already on the board and the new ones above them drop together (see 'spawn')
          for (const m of step.moves) this.animate(stage.piece(m.id), [{ transform: this.at(m.from) }, { transform: this.at(m.to) }], ms(stage.reduced ? 60 : FALL_MS), 'cubic-bezier(.4,.1,.6,1.15)');
          settle = steps[i + 1]?.kind !== 'spawn';
          if (settle) await this.wait(ms(stage.reduced ? 60 : FALL_MS));
          else continue;
          break;
        case 'spawn': {
          const fall = steps[i - 1];
          stage.commit(grids[i]!);
          this.clear();
          const D = ms(stage.reduced ? 60 : FALL_MS);
          if (fall?.kind === 'fall') for (const m of fall.moves) this.animate(stage.piece(m.id), [{ transform: this.at(m.from) }, { transform: this.at(m.to) }], D, 'cubic-bezier(.4,.1,.6,1.15)');
          for (const p of step.pieces) {
            this.animate(stage.piece(p.id), stage.reduced ? [{ opacity: 0 }, { opacity: 1 }]
              : [{ transform: this.at({ r: p.at.r - p.dropDistance, c: p.at.c }) }, { transform: this.at(p.at) }], D, 'cubic-bezier(.4,.1,.6,1.15)');
          }
          await this.wait(D);
          if (this.alive) playSfx('land');
          break;
        }
        case 'objectives':
          hooks.onProgress(step.progress);
          continue;
        case 'won':
          playSfx('win');
          buzz('win');
          await this.wait(stage.reduced ? 0 : 420);
          continue;
        case 'lost':
          playSfx('lose');
          buzz('lose');
          await this.wait(stage.reduced ? 0 : 250);
          continue;
        case 'turnEnd':
          continue;
      }
      if (!this.alive) return false;
      stage.commit(grids[i]!);
      this.clear();
      // merges and thawed parcels appear with a pop once their new look is on the board
      if (step.kind === 'remove' && !stage.reduced) {
        for (const c of step.created) {
          const at = this.at(c.at);
          this.animate(stage.piece(c.id), [{ transform: `${at} scale(.5)` }, { transform: `${at} scale(1.22)`, offset: 0.55 }, { transform: `${at} scale(1)` }], ms(200));
          this.ring(c.at, 1.5);
        }
      }
    }
    return this.alive;
  }

  private ring(p: Pos, cells: number): void {
    const { cell } = this.stage;
    const size = cell * cells;
    this.spark('fx2d-ring', { left: `${(p.c + 0.5) * cell - size / 2}px`, top: `${(p.r + 0.5) * cell - size / 2}px`, width: `${size}px`, height: `${size}px` },
      [{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.1)', opacity: 0 }], 360);
  }

  private blast(special: Special, p: Pos): void {
    const { cell, width, height } = this.stage;
    if (special === 'bomb') return this.ring(p, 3.4);
    const row = special === 'rocketRow';
    this.spark('fx2d-streak', row
      ? { left: '0', top: `${(p.r + 0.2) * cell}px`, width: `${width * cell}px`, height: `${cell * 0.6}px`, transformOrigin: `${(p.c + 0.5) * cell}px 50%` }
      : { top: '0', left: `${(p.c + 0.2) * cell}px`, height: `${height * cell}px`, width: `${cell * 0.6}px`, transformOrigin: `50% ${(p.r + 0.5) * cell}px` },
    [{ transform: row ? 'scaleX(0)' : 'scaleY(0)', opacity: 1 }, { transform: 'none', opacity: 1, offset: 0.5 }, { transform: 'none', opacity: 0 }], 340);
  }

  private remove(step: Extract<TimelineStep, { kind: 'remove' }>, D: number, hooks: Hooks2D): void {
    const { stage } = this;
    const chain = Math.max(1, step.cascadeIndex);
    if (chain >= 2) hooks.onCombo(chain);
    if (chain >= 2 || step.blasts.length) {
      playSfx('combo', chain + step.blasts.length);
      buzz('combo', chain + (step.blasts.length ? 1 : 0));
    } else {
      playSfx('pop', 1);
      buzz('clear');
    }
    for (const b of step.blasts) this.blast(b.special, b.origin);
    const groups = new Map<Color, { n: number; x: number; y: number }>();
    for (const { id, tile, at } of step.removed) {
      const base = this.at(at);
      this.animate(stage.piece(id), stage.reduced ? [{ opacity: 1 }, { opacity: 0 }]
        : [{ transform: `${base} scale(1)`, opacity: 1 }, { transform: `${base} scale(1.14)`, opacity: 1, offset: 0.35 }, { transform: `${base} scale(.2)`, opacity: 0 }], D);
      if (tile.kind !== 'parcel') continue;
      const g = groups.get(tile.color) ?? { n: 0, x: 0, y: 0 };
      groups.set(tile.color, { n: g.n + 1, x: g.x + (at.c + 0.5) * stage.cell, y: g.y + (at.r + 0.5) * stage.cell });
    }
    for (const [color, g] of groups) hooks.onCleared(color, g.n, g.x / g.n, g.y / g.n);
    for (const h of step.crateHits) {
      const base = this.at(h.at);
      this.animate(stage.piece(h.id), h.hp <= 0 ? [{ transform: base, opacity: 1 }, { transform: `${base} scale(.3)`, opacity: 0 }]
        : [{ transform: `${base} rotate(0)` }, { transform: `${base} rotate(-7deg)` }, { transform: `${base} rotate(6deg)` }, { transform: base }], D);
    }
    if (!stage.reduced) for (const o of [...step.thawed, ...step.unlocked]) this.ring(o.at, 1.3);
  }
}
