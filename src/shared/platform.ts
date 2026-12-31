/**
 * Host-portal bridge (docs/CRAZYGAMES_PREP.md, 決策 D111). The CrazyGames SDK v3 is only fetched on
 * *.crazygames.com, in a CrazyGames iframe, or with `?useLocalSdk=true` (see wantsSdk); everywhere else (own
 * hosting, dev, E2E) every call here is a no-op and saves stay in localStorage. The SDK never sees rules or RNG: it only receives lifecycle events
 * (gameplay start/stop, loading, happytime) and opaque save strings.
 */

interface CrazySdk {
  init(): Promise<void>;
  environment: 'uninitialized' | 'local' | 'crazygames' | 'disabled';
  game: {
    settings: { muteAudio?: boolean };
    addSettingsChangeListener(fn: (settings: { muteAudio?: boolean }) => void): void;
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
  };
  data: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };
}

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
/** Script download and init together. The SDK waits 7 s on unknown domains before resolving as `disabled`; never hold the game longer than this. */
export const SDK_DEADLINE_MS = 8000;

let sdk: CrazySdk | null = null;
/** The portal was expected but its SDK failed or was too slow: this visit saves on the device only. */
let offline = false;
const OFFLINE_SUFFIX = '.offline';
let muted = false;
const muteListeners = new Set<(muted: boolean) => void>();

/**
 * When to load the SDK: hosted on crazygames.com, `?useLocalSdk=true` (the SDK's own local test mode), or this
 * build shown inside a CrazyGames iframe from another host. For the last case submit the URL with
 * `?portal=crazygames`; Chromium and Safari also tell us through ancestorOrigins. The query only counts inside
 * an iframe, so the self-hosted site never contacts the SDK by itself.
 */
export function wantsSdk(where: { hostname: string; search: string; embedded: boolean; ancestors: readonly string[] }): boolean {
  const crazy = /(^|\.)crazygames\.com$/;
  const params = new URLSearchParams(where.search);
  if (crazy.test(where.hostname) || params.get('useLocalSdk') === 'true') return true;
  return where.embedded && (params.get('portal') === 'crazygames' || where.ancestors.some((origin) => {
    try { return crazy.test(new URL(origin).hostname); } catch { return false; }
  }));
}

function sdkRequested(): boolean {
  try {
    return wantsSdk({ hostname: location.hostname, search: location.search, embedded: window.self !== window.top, ancestors: Array.from(location.ancestorOrigins ?? []) });
  } catch {
    return false;
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error('sdk script failed'));
    document.head.appendChild(el);
  });
}

/** Swallow SDK errors: the portal must never be able to break play. */
function call(fn: (s: CrazySdk) => void): void {
  if (!sdk) return;
  try {
    fn(sdk);
  } catch {
    /* SDK unavailable or rejected the call */
  }
}

function setMuted(next: boolean): void {
  if (next === muted) return;
  muted = next;
  for (const fn of muteListeners) fn(muted);
}

/** Resolves once saves are readable. Call before anything reads storage. */
export async function initPlatform(): Promise<void> {
  if (typeof window === 'undefined' || !sdkRequested()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // One deadline over the whole start-up: a script that hangs on a bad network must not hold the boot screen.
    // Whatever arrives after it is ignored; this visit then plays and saves on this device.
    const candidate = await Promise.race([
      loadScript(SDK_URL).then(async () => {
        const found = (window as unknown as { CrazyGames?: { SDK?: CrazySdk } }).CrazyGames?.SDK;
        await found?.init();
        return found;
      }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('sdk timeout')), SDK_DEADLINE_MS); }),
    ]);
    if (!candidate) throw new Error('sdk missing');
    if (candidate.environment !== 'crazygames' && candidate.environment !== 'local') throw new Error(`sdk ${candidate.environment}`);
    sdk = candidate;
    call((s) => s.game.loadingStart());
    setMuted(!!sdk.game.settings.muteAudio);
    call((s) => s.game.addSettingsChangeListener((settings) => setMuted(!!settings.muteAudio)));
  } catch (e) {
    console.warn('[platform] CrazyGames SDK unavailable; playing with a local save', e);
    sdk = null;
    offline = true;
  } finally {
    clearTimeout(timer);
  }
}

export const platformActive = () => sdk !== null;

/** localStorage-shaped save access: the SDK data module on CrazyGames, localStorage elsewhere. Throws like localStorage. */
export const storage = {
  getItem(key: string): string | null {
    return sdk ? sdk.data.getItem(key) : localStorage.getItem(key);
  },
  setItem(key: string, value: string): void {
    if (sdk) sdk.data.setItem(key, value);
    else {
      localStorage.setItem(key, value);
      if (offline) localStorage.setItem(key + OFFLINE_SUFFIX, '1');
    }
  },
};

/**
 * A save written on this device during a visit whose SDK failed to start, now that the SDK works again; null
 * otherwise. Returned once: the caller decides which save to keep (storage.ts), and the other one is backed up.
 */
export function takeOfflineSave(key: string): string | null {
  if (!sdk) return null;
  try {
    if (!localStorage.getItem(key + OFFLINE_SUFFIX)) return null;
    localStorage.removeItem(key + OFFLINE_SUFFIX);
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
/** Keep the save that was not chosen on this device, so support can restore it. Never thrown away silently. */
export function backupSave(key: string, value: string): void {
  try {
    localStorage.setItem(key + '.backup', value);
  } catch {
    /* storage blocked */
  }
}

/** True while the portal asks the game to be silent; overrides the in-game sound and music toggles. */
export const isPlatformMuted = () => muted;
export function onPlatformMute(fn: (muted: boolean) => void): () => void {
  muteListeners.add(fn);
  return () => muteListeners.delete(fn);
}

let loading = true;
/** First playable frame shown (home scene ready or a level running). */
export function platformLoadingDone(): void {
  if (!loading) return;
  loading = false;
  call((s) => s.game.loadingStop());
}

let playing = false;
/** Level on screen and accepting moves → start; menus, results and pause overlays → stop. Deduplicated. */
export function setGameplay(on: boolean): void {
  if (on === playing) return;
  playing = on;
  if (on) platformLoadingDone();
  call((s) => (on ? s.game.gameplayStart() : s.game.gameplayStop()));
}

/** True when some scrollable ancestor of `el` can still move in the wheel's direction. */
function canScroll(el: Element | null, dy: number, dx: number): boolean {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (dy && /auto|scroll/.test(style.overflowY) && n.scrollHeight > n.clientHeight + 1) {
      if (dy < 0 ? n.scrollTop > 0 : n.scrollTop + n.clientHeight < n.scrollHeight - 1) return true;
    }
    if (dx && /auto|scroll/.test(style.overflowX) && n.scrollWidth > n.clientWidth + 1) {
      if (dx < 0 ? n.scrollLeft > 0 : n.scrollLeft + n.clientWidth < n.scrollWidth - 1) return true;
    }
  }
  return false;
}

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'PageUp', 'PageDown', 'Home', 'End']);

/**
 * Inside a portal iframe, wheel / scroll keys / long-press menus that the game doesn't use would scroll or
 * open menus on the host page. Lists inside the game keep scrolling; focused buttons and inputs keep their keys.
 */
export function installEmbedGuards(): void {
  if (typeof window === 'undefined' || window.self === window.top) return;
  window.addEventListener('wheel', (e) => {
    if (!canScroll(e.target as Element, e.deltaY, e.deltaX)) e.preventDefault();
  }, { passive: false });
  window.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement | null;
    if (SCROLL_KEYS.has(e.key) && (!t || t === document.body || t.tagName === 'CANVAS')) e.preventDefault();
  });
  document.addEventListener('contextmenu', (e) => {
    if (!(e.target as HTMLElement | null)?.closest('input, textarea')) e.preventDefault();
  });
}

/** Sparingly: big milestones only (house stage unveiled, town building finished), never per level. */
export function happytime(): void {
  call((s) => s.game.happytime());
}

/* ------------------------------------------------------------------------------------------------
 * CRAZYGAMES_FIX_SPEC §7.3: the platform interface the game talks to. Basic Launch uses the
 * implementations above (SDK lifecycle when present, localStorage otherwise); Full Launch only swaps
 * the bodies here. Call sites are listed in docs/CRAZYGAMES_PREP.md (§7.3 介接層).
 * ------------------------------------------------------------------------------------------------ */

/** A level is on screen and accepting moves (menus, results, tip cards and pause are not gameplay). */
export const onGameplayStart = (): void => setGameplay(true);
/** Left play: menu, result sheet, pause, tip card. */
export const onGameplayStop = (): void => setGameplay(false);
/** Portal mute changed (also fired by the SDK settings listener); the game's own toggles stay as they are. */
export const onMuteChange = onPlatformMute;

let paused = false;
const pauseListeners = new Set<(paused: boolean) => void>();
function setPaused(next: boolean): void {
  if (next === paused) return;
  paused = next;
  for (const fn of pauseListeners) fn(paused);
}
/**
 * Platform pause: the tab is hidden today; on Full Launch also the SDK's ad start / finish. Listeners freeze
 * the game's only clock (the hint cooldown); a hidden tab is not reported as gameplayStop. Returns an unsubscribe.
 */
export function onPause(fn: (paused: boolean) => void): () => void {
  pauseListeners.add(fn);
  return () => pauseListeners.delete(fn);
}
export const isPlatformPaused = () => paused;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => setPaused(document.visibilityState === 'hidden'));
}

/** Save slot (cloud via the SDK data module on CrazyGames, localStorage elsewhere). Throws like localStorage. */
export const saveData = (key: string, value: string): void => storage.setItem(key, value);
export const loadData = (key: string): string | null => storage.getItem(key);

/**
 * Rewarded ad, reserved for Full Launch. Basic Launch never calls it and shows no button for it; it resolves
 * `false` (no reward) so a stray call cannot grant anything.
 */
export function requestRewardedAd(_placement: 'hint' | 'extraMoves'): Promise<boolean> {
  return Promise.resolve(false);
}
