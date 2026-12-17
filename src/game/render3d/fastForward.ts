/**
 * §5.2: a tap or key press while a turn is still animating speeds the rest of that turn up. Presentation
 * only — the engine already committed the turn, so scoring and goals are identical either way.
 */
let handler: (() => void) | null = null;

export function setFastForwardHandler(fn: (() => void) | null): void {
  handler = fn;
}

export function requestFastForward(): void {
  handler?.();
}
