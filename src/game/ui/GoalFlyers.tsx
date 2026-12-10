import { useLayoutEffect, useRef } from 'react';
import { create } from 'zustand';
import type { Color } from '../engine';
import { ParcelIcon } from './ParcelIcon';

/**
 * D106 A4: "+n" chips that fly from the cleared parcels (screen position from the 3D scene) to
 * the matching goal on the order ticket, which then bumps. Display only — the HUD numbers still
 * come from the store's objective progress.
 */
interface Flyer { id: number; color: Color; n: number; x: number; y: number }

export const useFlyers = create<{ items: Flyer[]; push(f: Omit<Flyer, 'id'>): void; done(id: number): void }>((set) => {
  let next = 1;
  return {
    items: [],
    push: (f) => set((s) => ({ items: [...s.items.slice(-11), { ...f, id: next++ }] })),
    done: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
  };
});

function Chip({ f }: { f: Flyer }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const goal = document.querySelector<HTMLElement>(`[data-testid="goal-${f.color}"]`);
    const finish = () => useFlyers.getState().done(f.id);
    if (!el || !goal || typeof el.animate !== 'function') return finish();
    const to = goal.querySelector('svg')?.getBoundingClientRect() ?? goal.getBoundingClientRect();
    const dx = to.left + to.width / 2 - f.x;
    const dy = to.top + to.height / 2 - f.y;
    const fly = el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
        { transform: 'translate(-50%, -110%) scale(1.15)', opacity: 1, offset: 0.25 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.7)`, opacity: 0.9 },
      ],
      { duration: 720, easing: 'cubic-bezier(.45,0,.35,1)', fill: 'forwards' },
    );
    fly.onfinish = () => {
      goal.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
      finish();
    };
    return () => fly.cancel();
  }, [f]);
  return (
    <div ref={ref} className="goal-flyer" style={{ left: f.x, top: f.y }} aria-hidden>
      <ParcelIcon color={f.color} size={22} />
      <b>+{f.n}</b>
    </div>
  );
}

export function GoalFlyers() {
  const items = useFlyers((s) => s.items);
  return (
    <>
      {items.map((f) => (
        <Chip key={f.id} f={f} />
      ))}
    </>
  );
}
