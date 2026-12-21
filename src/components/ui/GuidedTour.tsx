import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';

const TOUR_STORAGE_KEY = 'marketmind_guided_tour_done_v1';

const TOUR_STEPS = [
  {
    title: 'Data Source Badge',
    body: 'Check here at any time to verify whether quotes are Live, Delayed, or using the local Seed Fallback. Hover or tap for timestamps.',
    target: '[data-tour="data-source"]',
  },
  {
    title: 'AI StockMatch',
    body: 'Set your sector, risk tolerance, horizon, style, and cap-tier filters to rank NIFTY 50 equities. Match fit (Blue) is always kept separate from the volatility outlook cone (Pink).',
    target: null,
  },
  {
    title: 'Natural-Language Command Bar',
    body: 'Press Ctrl/Cmd + K (or /) and type plain English like "Compare INFY and TCS over 6M" or "Oil up 20% scenario". Gemini shows the parsed action before running.',
    target: '[data-tour="command-bar"]',
  },
  {
    title: 'AI Analyst on Charts',
    body: 'Open any stock and click any candle or the "Why did this move?" button for a grounded Gemini summary with sources and caveats.',
    target: '[data-tour="ai-analyst"]',
  },
  {
    title: 'Honest Model Arena & Ledger',
    body: 'Model Arena compares 5 real rules against Buy & Hold with transaction costs. Forecasts you save lock into an immutable ledger scored after maturity.',
    target: null,
  },
];

export const GuidedTour: React.FC = () => {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    // Only offer on workspace routes (not the marketing landing page)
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          role="dialog"
          aria-label="Workspace quick tour"
          className="fixed right-4 bottom-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[#F16BC8]/40 bg-white p-4 shadow-2xl dark:bg-[#10182B]"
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
      )}
    </AnimatePresence>
  );
};
