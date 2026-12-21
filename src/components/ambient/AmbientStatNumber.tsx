import React, { useEffect, useRef } from 'react';
import { subscribeAmbientClock } from '../../utils/ambientClock';
import { useAmbientLoopActive } from '../../hooks/useAmbientAllowed';

interface AmbientStatNumberProps {
  value: number;
  suffix?: string;
  className?: string;
}

const AmbientStatNumber: React.FC<AmbientStatNumberProps> = ({
  value,
  suffix = '',
  className = '',
}) => {
  const numRef = useRef<HTMLSpanElement>(null);
  const { active, reduced } = useAmbientLoopActive(numRef);
  const countedRef = useRef(false);

  useEffect(() => {
    const el = numRef.current;
    if (!el) return;

    if (reduced) {
      el.textContent = `${value}${suffix}`;
      el.style.opacity = '1';
      el.style.transform = 'translate3d(0, 0, 0)';
      return;
    }

    if (!active) return;

    let countElapsed = countedRef.current ? 900 : 0;
    const countDuration = 720;
    let tickElapsed = 0;

    return subscribeAmbientClock((_now, dt) => {
      if (!countedRef.current) {
        countElapsed += dt;
        const t = Math.min(1, countElapsed / countDuration);
        const eased = 1 - Math.pow(1 - t, 3);
        const current = Math.round(value * eased);
        el.textContent = `${current}${suffix}`;
        if (t >= 1) {
          countedRef.current = true;
          el.textContent = `${value}${suffix}`;
        }
        return;
      }

      tickElapsed += dt;
      if (tickElapsed >= 10000) {
        tickElapsed = 0;
        if (typeof el.animate === 'function') {
          el.animate(
            [
              { transform: 'translateY(0) scale(1)', opacity: 1 },
              { transform: 'translateY(-2px) scale(1.03)', opacity: 0.78 },
              { transform: 'translateY(0) scale(1)', opacity: 1 },
            ],
            { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
          );
        }
      }
    });
  }, [active, reduced, value, suffix]);

  return (
    <span ref={numRef} className={`inline-block font-mono-tabular ${className}`}>
      {value}
      {suffix}
    </span>
  );
};

export default AmbientStatNumber;
