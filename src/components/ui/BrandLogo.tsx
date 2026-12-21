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
          rx="6"
          className="fill-[#0B1020] stroke-[#9BB1D7]/25 dark:fill-[#10182B] dark:stroke-[#9BB1D7]/20"
          strokeWidth="1.2"
        />
        {/* Historical trajectory in Electric Blue */}
        <path
          d="M5.5 17.5L10.2 12.6L13.5 14.5L15.6 11.4"
          stroke="#4CA5FF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* AI signal vector in Neon Pink */}
        <path
          d="M15.6 11.4L20.5 7.5"
          stroke="#F16BC8"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeDasharray="2 2"
        />
        <circle cx="15.6" cy="11.4" r="1.8" fill="#F5F7FF" stroke="#3478F6" strokeWidth="1" />
        <circle cx="20.5" cy="7.5" r="1.5" fill="#F16BC8" />
      </svg>

      {!collapsed && (
        <span className="inline-flex flex-col leading-none">
          <span className="font-display text-[14.5px] font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
            MarketPulse AI
          </span>
          {showTagline && (
            <span className="mt-0.5 text-[9.5px] font-medium tracking-[0.06em] text-[#52627C] dark:text-[#A5B1C7]">
              See the signal. Understand the market.
            </span>
          )}
        </span>
      )}
    </span>
  );
};
