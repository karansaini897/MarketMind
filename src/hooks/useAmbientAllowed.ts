import { useEffect, useState } from 'react';
import {
  getAmbientReducedState,
  subscribeAmbientState,
} from '../utils/ambientClock';

export function useIsMobileViewport(breakpointPx = 768): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(`(max-width: ${breakpointPx - 1}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(`(max-width: ${breakpointPx - 1}px)`);
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [breakpointPx]);

  return isMobile;
}

export function useElementInView(
  ref: React.RefObject<Element | null>,
  rootMargin = '80px'
): boolean {
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInView(entry.isIntersecting);
      },
      { rootMargin, threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, rootMargin]);

  return inView;
}

export function useAmbientReduced(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => getAmbientReducedState());

  useEffect(() => {
    setReduced(getAmbientReducedState());
    return subscribeAmbientState(() => {
      setReduced(getAmbientReducedState());
    });
  }, []);

  return reduced;
}

export function useAmbientLoopActive(
  ref: React.RefObject<Element | null>,
  options?: { disableOnMobile?: boolean }
): { active: boolean; reduced: boolean; isMobile: boolean; inView: boolean } {
  const inView = useElementInView(ref);
  const reduced = useAmbientReduced();
  const isMobile = useIsMobileViewport(768);
  const blockedByMobile = Boolean(options?.disableOnMobile && isMobile);
  return {
    active: inView && !reduced && !blockedByMobile,
    reduced,
    isMobile,
    inView,
  };
}
