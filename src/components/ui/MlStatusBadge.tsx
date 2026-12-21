import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2 } from 'lucide-react';
import type { MlArtifactStatus } from '../../services/providers/mlProvider';

function formatShortDate(iso: string | null): string {
  if (!iso) return 'unknown';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const MlStatusBadge: React.FC<{
  status: MlArtifactStatus;
  trainedAt: string | null;
  ageDays?: number | null;
  compact?: boolean;
}> = ({ status, trainedAt, ageDays, compact = false }) => {
  if (status === 'loading') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[rgba(11,16,32,0.12)] bg-slate-100 px-2 py-0.5 text-[10.5px] font-medium text-[#465570] dark:border-[rgba(155,177,215,0.16)] dark:bg-[#131E33] dark:text-[#A5B1C7]">
        <Loader2 className="h-3 w-3 animate-spin" />
        Loading ML artifacts
      </span>
    );
  }

  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F16BC8]/35 bg-[#F16BC8]/10 px-2 py-0.5 text-[10.5px] font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        {compact ? `ML · ${formatShortDate(trainedAt)}` : `ML artifacts loaded · Trained ${formatShortDate(trainedAt)}`}
      </span>
    );
  }

  if (status === 'stale') {
    return (
      <span
        title={`Trained ${ageDays ?? '?'} days ago (>14 day threshold). Using ML outputs with staleness notice.`}
        className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300"
      >
        <AlertTriangle className="h-3 w-3 shrink-0" />
        ML artifacts stale ({formatShortDate(trainedAt)})
      </span>
    );
  }

  if (status === 'invalid') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/12 px-2 py-0.5 text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
        <AlertTriangle className="h-3 w-3 shrink-0" />
        ML artifacts invalid
      </span>
    );
  }

  return (
    <span
      title="Run ml/train.ipynb in Colab and commit metrics.json and predictions.json into public/models/."
      className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10.5px] font-medium text-amber-800 dark:text-amber-300"
    >
      <Info className="h-3 w-3 shrink-0" />
      {compact ? 'ML not loaded (baseline)' : 'ML artifacts not loaded'}
    </span>
  );
};
