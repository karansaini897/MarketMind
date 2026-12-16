import React from 'react';

interface BrandLogoProps {
  collapsed?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ collapsed = false, className = '' }) => {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1.5"
          y="1.5"
          width="21"
          height="21"
          rx="5.5"
          className="stroke-slate-300 dark:stroke-white/15 fill-slate-900 dark:fill-[#161A22]"
          strokeWidth="1.2"
        />
        <path
          d="M5.5 15.5L9.5 11.2L13 13.4L18.5 7.5"
          stroke="#6366F1"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15.2 7.5H18.5V10.8"
          stroke="#10B981"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9.5" cy="11.2" r="1.4" fill="#F8FAFC" />
      </svg>
      {!collapsed && (
        <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
          MARKETMIND
        </span>
      )}
    </span>
  );
};
