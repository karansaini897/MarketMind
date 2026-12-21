import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const TOUR_STORAGE_KEY = 'marketmind_guided_tour_done_v2';

interface TourStep {
  title: string;
  body: string;
  selectors: string[];
  preferredPlacement: 'bottom' | 'top' | 'left' | 'right';
}

// Strictly capped at 4 focused steps
const TOUR_STEPS: TourStep[] = [
  {
    title: 'Data Source Badge',
    body: 'Verify whether quotes are Live, Delayed, or local Seed Fallback at any time.',
    selectors: ['[data-tour="data-source"]'],
    preferredPlacement: 'bottom',
  },
  {
    title: 'Command Bar',
    body: 'Press Ctrl/Cmd + K to compare stocks, jump to sectors, or run macro scenarios.',
    selectors: ['[data-tour="command-bar"]'],
    preferredPlacement: 'bottom',
  },
  {
    title: 'AI StockMatch & Explainability',
    body: 'Filter NIFTY 50 stocks by your profile (Blue) separate from the outlook cone (Pink). Open Predictions to inspect feature drivers and uncertainty.',
    selectors: ['[data-tour="nav-stockmatch"]', '[data-tour="ai-analyst"]'],
    preferredPlacement: 'right',
  },
  {
    title: 'Signals & Grounded News',
    body: 'Review deterministic or Gemini-grounded market signals here, and score headlines to populate the sector sentiment heatmap.',
    selectors: ['[data-tour="signals-panel"]', '[data-tour="ai-analyst"]'],
    preferredPlacement: 'left',
  },
];

interface Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function findVisibleTarget(selectors: string[]): HTMLElement | null {
  for (const sel of selectors) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) {
      return el;
    }
  }
  return null;
}

function overlapArea(a: Rect, b: Rect): number {
  const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return x * y;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function makeRect(left: number, top: number, width: number, height: number): Rect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

function computeAnchoredPosition(
  targetRect: Rect | null,
  avoidRects: Rect[],
  popoverW: number,
  popoverH: number,
  preferred: TourStep['preferredPlacement']
): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;
  const gap = 12;

  const isMobile = vw < 640;
  if (!targetRect) {
    // Dock cleanly at bottom on mobile so the page masthead stays readable
    if (isMobile) {
      return {
        top: clamp(vh - popoverH - margin, margin, vh - popoverH - margin),
        left: clamp((vw - popoverW) / 2, margin, vw - popoverW - margin),
      };
    }
    return {
      top: clamp(80, margin, vh - popoverH - margin),
      left: clamp(270, margin, vw - popoverW - margin),
    };
  }

  const candidates: Record<'bottom' | 'top' | 'left' | 'right', { left: number; top: number }> = {
    bottom: {
      left: clamp(targetRect.left + targetRect.width / 2 - popoverW / 2, margin, vw - popoverW - margin),
      top: clamp(targetRect.bottom + gap, margin, vh - popoverH - margin),
    },
    top: {
      left: clamp(targetRect.left + targetRect.width / 2 - popoverW / 2, margin, vw - popoverW - margin),
      top: clamp(targetRect.top - popoverH - gap, margin, vh - popoverH - margin),
    },
    left: {
      left: clamp(targetRect.left - popoverW - gap, margin, vw - popoverW - margin),
      top: clamp(targetRect.top, margin, vh - popoverH - margin),
    },
    right: {
      left: clamp(targetRect.right + gap, margin, vw - popoverW - margin),
      top: clamp(targetRect.top, margin, vh - popoverH - margin),
    },
  };

  // Order candidates starting with preferred, flipping opposite first
  const order: Array<'bottom' | 'top' | 'left' | 'right'> =
    preferred === 'bottom'
      ? ['bottom', 'top', 'left', 'right']
      : preferred === 'top'
        ? ['top', 'bottom', 'left', 'right']
        : preferred === 'left'
          ? ['left', 'bottom', 'top', 'right']
          : ['right', 'bottom', 'left', 'top'];

  let best = candidates[preferred];
  let bestScore = Infinity;

  for (let i = 0; i < order.length; i++) {
    const pos = candidates[order[i]];
    const box = makeRect(pos.left, pos.top, popoverW, popoverH);
    const targetOverlap = overlapArea(box, targetRect);
    const avoidOverlap = avoidRects.reduce((acc, r) => acc + overlapArea(box, r), 0);
    // Heavily penalize overlapping the target or key protected sections ("Signals Worth Watching")
    const score = targetOverlap * 100 + avoidOverlap * 50 + i * 20;
    if (score < bestScore) {
      bestScore = score;
      best = pos;
    }
  }

  return best;
}

export const GuidedTour: React.FC = () => {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 68, left: 16 });
  const [highlightRect, setHighlightRect] = useState<Rect | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (location.pathname === '/') return;
    try {
      const done = localStorage.getItem(TOUR_STORAGE_KEY);
      if (!done) {
        const timer = setTimeout(() => setOpen(true), 600);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage errors
    }
  }, [location.pathname]);

  const finish = () => {
    setOpen(false);
    try {
      localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  const step = TOUR_STEPS[stepIdx];

  const reposition = useCallback(() => {
    if (!open) return;
    const target = findVisibleTarget(step.selectors);
    const targetRect = target ? target.getBoundingClientRect() : null;
    setHighlightRect(targetRect ? makeRect(targetRect.left, targetRect.top, targetRect.width, targetRect.height) : null);

    const avoidSelectors = ['[data-tour="signals-panel"]'];
    const avoidRects: Rect[] = [];
    for (const sel of avoidSelectors) {
      const el = document.querySelector<HTMLElement>(sel);
      if (!el || el === target) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) {
        avoidRects.push(makeRect(r.left, r.top, r.width, r.height));
      }
    }

    const pw = popoverRef.current?.offsetWidth || Math.min(340, window.innerWidth - 24);
    const ph = popoverRef.current?.offsetHeight || 168;

    const next = computeAnchoredPosition(
      targetRect ? makeRect(targetRect.left, targetRect.top, targetRect.width, targetRect.height) : null,
      avoidRects,
      pw,
      ph,
      step.preferredPlacement
    );
    setCoords(next);
  }, [open, step]);

  useLayoutEffect(() => {
    reposition();
  }, [reposition, location.pathname, stepIdx]);

  useEffect(() => {
    if (!open) return;
    const handle = () => reposition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('resize', handle);
    window.addEventListener('scroll', handle, true);
    window.addEventListener('keydown', onKeyDown);
    const timer = setTimeout(reposition, 120);
    return () => {
      window.removeEventListener('resize', handle);
      window.removeEventListener('scroll', handle, true);
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(timer);
    };
  }, [open, reposition, finish]);

  return (
    <AnimatePresence>
      {open && (
        <>
          {highlightRect && (
            <div
              aria-hidden="true"
              style={{
                top: Math.max(0, highlightRect.top - 4),
                left: Math.max(0, highlightRect.left - 4),
                width: highlightRect.width + 8,
                height: highlightRect.height + 8,
              }}
              className="pointer-events-none fixed z-40 rounded-xl ring-2 ring-[#F16BC8]/80 transition-all duration-150"
            />
          )}
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            role="dialog"
            aria-label="Workspace quick tour"
            data-tour-popover="true"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-50 w-[min(340px,calc(100vw-24px))] rounded-2xl border border-[#F16BC8]/45 bg-white p-4 shadow-2xl dark:bg-[#10182B]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  Quick Tour ({stepIdx + 1} / {TOUR_STEPS.length})
                </span>
              </div>
              <button
                type="button"
                onClick={finish}
                aria-label="Skip guided tour"
                className="cursor-pointer rounded p-0.5 text-[#6E7D96] hover:text-[#0A1020] dark:text-[#697790] dark:hover:text-[#F5F7FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="mt-1.5 font-display text-sm font-bold text-[#0A1020] dark:text-[#F5F7FF]">
              {step.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#465570] dark:text-[#A5B1C7]">
              {step.body}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={finish}
                className="cursor-pointer text-[11px] font-medium text-[#6E7D96] hover:underline dark:text-[#A5B1C7]"
              >
                Skip tour
              </button>
              <div className="flex items-center gap-2">
                {stepIdx > 0 && (
                  <button
                    type="button"
                    onClick={() => setStepIdx((i) => i - 1)}
                    className="cursor-pointer rounded-md border border-[rgba(11,16,32,0.12)] px-2.5 py-1 text-[11px] font-medium text-[#465570] dark:border-[rgba(155,177,215,0.16)] dark:text-[#A5B1C7]"
                  >
                    Back
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (stepIdx < TOUR_STEPS.length - 1) setStepIdx((i) => i + 1);
                    else finish();
                  }}
                  className="cursor-pointer rounded-md bg-[#3478F6] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2563EB]"
                >
                  {stepIdx < TOUR_STEPS.length - 1 ? 'Next' : 'Got it'}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};
