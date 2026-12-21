import React, { useEffect, useState } from 'react';
import { getDataSourceStatus, subscribeDataSource } from '../../services/marketService';
import type { DataSourceMeta } from '../../types/dataSource';

export const DataSourceBadge: React.FC<{
  compact?: boolean;
  override?: DataSourceMeta;
}> = ({ compact = false, override }) => {
  const [globalStatus, setGlobalStatus] = useState<DataSourceMeta>(() => getDataSourceStatus());
  const [open, setOpen] = useState(false);

  useEffect(() => subscribeDataSource(setGlobalStatus), []);
  const status = override ?? globalStatus;

  const label =
    status.source === 'live'
      ? 'Live Feed'
      : status.source === 'delayed'
        ? 'Delayed Feed'
        : 'Demo Fallback';

  const dotClass =
    status.source === 'live'
      ? 'bg-emerald-500'
      : status.source === 'delayed'
        ? 'bg-amber-500'
        : 'bg-[#EC72C5]';

  const textClass =
    status.source === 'live'
      ? 'text-emerald-700 dark:text-emerald-400'
      : status.source === 'delayed'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-[#A91E73] dark:text-[#EC72C5]';

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        data-tour="data-source-badge"
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={`Data source status: ${label}`}
        aria-expanded={open}
        className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A] dark:hover:bg-[#312D27] ${textClass}`}
      >
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass} ${
            status.source === 'live' ? 'ambient-live-dot' : ''
          }`}
          aria-hidden="true"
        />
        <span>{compact ? status.source.toUpperCase() : label}</span>
      </button>

      {open && (
        <div
          role="tooltip"
          className="absolute top-full right-0 z-50 mt-2 w-72 rounded-md border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] p-3 text-left dark:border-[rgba(244,239,229,0.18)] dark:bg-[#282520]"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
            <span>Data Source: {label}</span>
            <span className="font-mono-tabular text-[10px] font-normal text-[#635B50] dark:text-[#9D9587]">
              {status.isDelayed ? 'Delayed' : 'Fresh'}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
            {status.reason || 'Market quotes hydrated from server-side provider.'}
          </p>
          <div className="mt-2 border-t border-[rgba(28,25,21,0.08)] pt-1.5 font-mono-tabular text-[10px] text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#9D9587]">
            As of: {new Date(status.asOf).toLocaleString('en-IN')}
          </div>
        </div>
      )}
    </div>
  );
};
