export type AmbientCallback = (nowMs: number, dtMs: number) => void;

interface Subscription {
  cb: AmbientCallback;
  active: boolean;
}

const FPS_HIGH_MS = 1000 / 60;
const FPS_LOW_MS = 1000 / 30;

const subscribers = new Set<Subscription>();
let rafId: number | null = null;
let lastFrameMs = 0;
let userReduced = false;
let systemReduced = false;
let docVisible = true;
let windowFocused = true;
let listenersBound = false;
let mediaQueryList: MediaQueryList | null = null;
const stateListeners = new Set<() => void>();

function notifyStateListeners(): void {
  for (const listener of stateListeners) {
    listener();
  }
}

function isLowPowerDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const cores = navigator.hardwareConcurrency;
  return typeof cores === 'number' && cores > 0 && cores <= 4;
}

export function isAmbientGloballyAllowed(): boolean {
  return !userReduced && !systemReduced && docVisible;
}

export function getAmbientReducedState(): boolean {
  return userReduced || systemReduced;
}

export function subscribeAmbientState(listener: () => void): () => void {
  bindEnvironmentListeners();
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

function bindEnvironmentListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  docVisible = document.visibilityState === 'visible';
  windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;

  if (window.matchMedia) {
    mediaQueryList = window.matchMedia('(prefers-reduced-motion: reduce)');
    systemReduced = mediaQueryList.matches;
    const onMotionChange = (e: MediaQueryListEvent) => {
      systemReduced = e.matches;
      if (systemReduced) stopLoop();
      else ensureLoop();
      notifyStateListeners();
    };
    mediaQueryList.addEventListener('change', onMotionChange);
  }

  document.addEventListener('visibilitychange', () => {
    docVisible = document.visibilityState === 'visible';
    if (!docVisible) stopLoop();
    else {
      lastFrameMs = 0;
      ensureLoop();
    }
    notifyStateListeners();
  });

  window.addEventListener('focus', () => {
    windowFocused = true;
  });

  window.addEventListener('blur', () => {
    windowFocused = false;
  });
}

function stopLoop(): void {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  lastFrameMs = 0;
}

function tick(nowMs: number): void {
  rafId = null;
  if (!isAmbientGloballyAllowed() || subscribers.size === 0) {
    lastFrameMs = 0;
    return;
  }

  const targetInterval = !windowFocused || isLowPowerDevice() ? FPS_LOW_MS : FPS_HIGH_MS;
  if (lastFrameMs === 0) {
    lastFrameMs = nowMs;
  }
  const elapsed = nowMs - lastFrameMs;

  if (elapsed >= targetInterval) {
    const dtMs = Math.min(elapsed, 120);
    lastFrameMs = nowMs - (elapsed % targetInterval);
    for (const sub of subscribers) {
      if (sub.active) {
        sub.cb(nowMs, dtMs);
      }
    }
  }

  if (subscribers.size > 0 && isAmbientGloballyAllowed()) {
    rafId = requestAnimationFrame(tick);
  }
}

function ensureLoop(): void {
  bindEnvironmentListeners();
  if (rafId !== null) return;
  if (!isAmbientGloballyAllowed() || subscribers.size === 0) return;
  rafId = requestAnimationFrame(tick);
}

export function setAmbientReduced(reduced: boolean): void {
  bindEnvironmentListeners();
  if (userReduced === reduced) return;
  userReduced = reduced;
  if (reduced) stopLoop();
  else ensureLoop();
  notifyStateListeners();
}

export function subscribeAmbientClock(cb: AmbientCallback): () => void {
  bindEnvironmentListeners();
  const sub: Subscription = { cb, active: true };
  subscribers.add(sub);
  ensureLoop();
  return () => {
    sub.active = false;
    subscribers.delete(sub);
    if (subscribers.size === 0) stopLoop();
  };
}

export function getAmbientTargetFps(): 30 | 60 {
  return !windowFocused || isLowPowerDevice() ? 30 : 60;
}
