/**
 * The boot screen painted by index.html (CRAZYGAMES_FIX_SPEC §6.1). Code reports real milestones
 * (`bootProgress`) and removes it once the first screen has something to show (`hideBootLoader`).
 */
export function bootProgress(p: number): void {
  try {
    (window as unknown as { __bootProgress?: (p: number) => void }).__bootProgress?.(p);
  } catch {
    /* no boot screen (tests) */
  }
}

let hidden = false;
export function hideBootLoader(): void {
  if (hidden || typeof document === 'undefined') return;
  hidden = true;
  bootProgress(1);
  const el = document.getElementById('boot');
  if (!el) return;
  el.classList.add('done');
  window.setTimeout(() => el.remove(), 450);
}

export const bootLoaderHidden = () => hidden;
