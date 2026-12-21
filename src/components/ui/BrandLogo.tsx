import React from 'react';

interface BrandLogoProps {
  collapsed?: boolean;
  showExchangeSubtitle?: boolean;
  showSubtitle?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  collapsed = false,
  showExchangeSubtitle = false,
  showSubtitle = false,
  className = '',
}) => {
  const showTagline = showExchangeSubtitle || showSubtitle;
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 26 26"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="24"
          height="24"
          rx="4"
          className="fill-[#1C1915] stroke-[#A89F91]/30 dark:fill-[#201E1A] dark:stroke-[#F4EFE5]/20"
          strokeWidth="1"
        />
        {/* Historical trajectory in Blue */}
        <path
          d="M5.5 17.5L10.2 12.6L13.5 14.5L15.6 11.4"
          stroke="#60A5FA"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* AI signal vector in Pink */}
        <path
          d="M15.6 11.4L20.5 7.5"
          stroke="#EC72C5"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeDasharray="2 2"
        />
        <circle cx="15.6" cy="11.4" r="1.7" fill="#F4EFE5" stroke="#2563EB" strokeWidth="1" />
        <circle cx="20.5" cy="7.5" r="1.4" fill="#EC72C5" />
      </svg>

      {!collapsed && (
        <span className="inline-flex flex-col leading-none">
          <span className="font-display text-[16px] font-semibold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
            MarketPulse AI
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[10px] font-normal tracking-[0.02em] text-[#635B50] dark:text-[#9D9587]">
              See the signal. Understand the market.
            </span>
          )}
        </span>
      )}
    </span>
  );
};
