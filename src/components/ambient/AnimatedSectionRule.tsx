import React, { useEffect, useRef } from 'react';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';

interface AnimatedSectionRuleProps {
  sectionNumber: number;
  label?: string;
  accentClass?: string;
}

const AnimatedSectionRule: React.FC<AnimatedSectionRuleProps> = ({
  sectionNumber,
  label,
  accentClass = 'text-[#9A7420] dark:text-[#D9B15C]',
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const { active, reduced } = useAmbientLoopActive(wrapRef);
  const drawnRef = useRef(false);

  const formattedTarget = String(sectionNumber).padStart(2, '0');

  useEffect(() => {
    const line = lineRef.current;
    const num = numRef.current;
    if (!line || !num) return;

    if (reduced) {
      line.style.transform = 'scaleX(1)';
      num.textContent = formattedTarget;
      return;
    }

    if (!active || drawnRef.current) return;

    line.style.transform = 'scaleX(0)';
    num.textContent = '00';
    let elapsed = 0;
    const duration = 680;

    return subscribeAmbientClock((_now, dt) => {
      elapsed += dt;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      line.style.transform = `scaleX(${eased.toFixed(3)})`;
      const stepped = Math.max(0, Math.round(sectionNumber * eased));
      num.textContent = String(stepped).padStart(2, '0');
      if (t >= 1) {
        drawnRef.current = true;
        line.style.transform = 'scaleX(1)';
        num.textContent = formattedTarget;
      }
    });
  }, [active, reduced, sectionNumber, formattedTarget]);

  return (
    <div ref={wrapRef} className="mb-8 flex items-center gap-3">
      <span
        ref={numRef}
        className={`shrink-0 font-mono-tabular text-xs font-semibold ${accentClass}`}
      >
        {formattedTarget}
      </span>
      <span
        aria-hidden="true"
        className="block h-px w-10 shrink-0 bg-[#9A7420] dark:bg-[#D9B15C]"
      />
      <span
        ref={lineRef}
        aria-hidden="true"
        className="block h-px flex-1 origin-left bg-[rgba(28,25,21,0.16)] will-change-transform dark:bg-[rgba(244,239,229,0.16)]"
      />
      {label && (
        <span className="shrink-0 font-mono-tabular text-[10px] uppercase tracking-wider text-[#635B50] dark:text-[#9D9587]">
          {label}
        </span>
      )}
    </div>
  );
};

export default AnimatedSectionRule;
