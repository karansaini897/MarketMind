import React, { useEffect, useRef } from 'react';
import { useAmbientReduced, useIsMobileViewport } from '../../hooks/useAmbientAllowed';

interface MagneticCtaButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary';
  showProgressLine?: boolean;
}

const MAX_OFFSET_PX = 12;

const MagneticCtaButton: React.FC<MagneticCtaButtonProps> = ({
  children,
  variant = 'primary',
  showProgressLine = true,
  className = '',
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const reduced = useAmbientReduced();
  const isMobile = useIsMobileViewport(768);
  const finePointerRef = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      finePointerRef.current = window.matchMedia('(pointer: fine)').matches;
    }
  }, []);

  const canMagnet = !reduced && !isMobile;

  const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseMove?.(e);
    if (!canMagnet || !finePointerRef.current || !btnRef.current) return;
    const rect = btnRef.current.getBoundingClientRect();
    const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    const tx = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, relX * MAX_OFFSET_PX));
    const ty = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, relY * MAX_OFFSET_PX));
    btnRef.current.style.transition = 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)';
    btnRef.current.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
  };

  const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    onMouseLeave?.(e);
    if (!btnRef.current) return;
    btnRef.current.style.transition = 'transform 280ms cubic-bezier(0.16, 1, 0.3, 1)';
    btnRef.current.style.transform = 'translate3d(0, 0, 0)';
  };

  const tone =
    variant === 'primary'
      ? 'border border-[#D9B15C]/55 bg-[#1D4ED8] text-[#FCFBF7] hover:border-[#E8C773] hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:border-[#E8C773] dark:hover:bg-[#3B82F6]'
      : 'border border-[rgba(28,25,21,0.22)] text-[#1C1915] hover:border-[#9A7420] hover:text-[#1D4ED8] dark:border-[rgba(244,239,229,0.2)] dark:text-[#F4EFE5] dark:hover:border-[#D9B15C] dark:hover:text-[#60A5FA]';

  return (
    <button
      ref={btnRef}
      type="button"
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative inline-flex cursor-pointer items-center justify-center gap-2 overflow-hidden rounded font-semibold whitespace-nowrap transition-colors will-change-transform ${tone} ${className}`}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      {showProgressLine && !reduced && !isMobile && (
        <span
          aria-hidden="true"
          className={`ambient-cta-line pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] ${
            variant === 'primary'
              ? 'bg-[#E8C773]'
              : 'bg-[#9A7420] dark:bg-[#D9B15C]'
          }`}
        />
      )}
    </button>
  );
};

export default MagneticCtaButton;
