import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import { getMarketOverview, getNewsFeed } from '../services/marketService';
import type { Direction, NewsArticle } from '../types/market';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { EventImpactMap, SentimentTimelineChart } from '../components/charts/DataVisuals';
import { DemoDisclosure, DirectionIndicator } from '../components/ui/SignalBadges';

const CATEGORIES: ('All' | NewsArticle['category'])[] = [
  'All',
  'Indian Markets',
  'Global Markets',
  'RBI & Monetary Policy',
  'Company Earnings',
  'Technology',
  'Commodities',
  'Economy',
  'Corporate Announcements',
  'Geopolitics',
];

export const NewsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const articles = getNewsFeed();
  const overview = getMarketOverview();

  const initialId = searchParams.get('article') ?? articles[0].id;
  const [category, setCategory] = useState<'All' | NewsArticle['category']>('All');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Direction>('All');
  const [selectedId, setSelectedId] = useState(initialId);

  const filtered = useMemo(() => {
    return articles.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (sentimentFilter !== 'All' && a.sentiment !== sentimentFilter) return false;
      return true;
    });
  }, [articles, category, sentimentFilter]);

  const activeArticle = useMemo(
    () =>
      filtered.find((a) => a.id === selectedId) ??
      articles.find((a) => a.id === selectedId) ??
      filtered[0] ??
      articles[0],
    [filtered, articles, selectedId]
  );

  const sentimentCounts = useMemo(() => {
    const bull = articles.filter((a) => a.sentiment === 'Bullish').length;
    const neut = articles.filter((a) => a.sentiment === 'Neutral').length;
    const bear = articles.filter((a) => a.sentiment === 'Bearish').length;
    return { bull, neut, bear };
  }, [articles]);

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              News Intelligence
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Simulated financial headlines, sentiment trajectories, and cross-sector event mapping.
            </p>
          </div>
          <DemoDisclosure compact />
        </div>

        {/* Sentiment Summary + Timeline */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Sample News Sentiment Balance
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Across {articles.length} illustrative demo briefings
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {sentimentCounts.bull}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">Positive</div>
              </div>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-amber-600 dark:text-amber-400">
                  {sentimentCounts.neut}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">Neutral</div>
              </div>
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-rose-600 dark:text-rose-400">
                  {sentimentCounts.bear}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">Negative</div>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-white/8 dark:text-slate-400">
              All articles are simulated sample items created solely for interface demonstration.
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-white/8 dark:bg-[#12151B]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Simulated Sentiment Trend Over Time
            </h2>
            <div className="mt-2">
              <SentimentTimelineChart data={overview.sentiment.timeline} />
            </div>
          </section>
        </div>

        {/* Category & Sentiment Filters */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-white/8 dark:bg-[#12151B]">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <TabPillGuide
            ariaLabel="Filter news by sentiment"
            value={sentimentFilter}
            onChange={(v) => setSentimentFilter(v as 'All' | Direction)}
            options={[
              { value: 'All', label: 'All' },
              { value: 'Bullish', label: 'Positive' },
              { value: 'Neutral', label: 'Neutral' },
              { value: 'Bearish', label: 'Negative' },
            ]}
          />
        </section>

        {/* Feed + Analysis Inspector */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Feed */}
          <section className="space-y-2.5 lg:col-span-5">
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-white/10 dark:bg-[#12151B]">
                No simulated articles match this filter combination.
              </div>
            ) : (
              filtered.map((art) => {
                const active = art.id === activeArticle.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedId(art.id)}
                    className={`w-full cursor-pointer rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-indigo-500/60 bg-indigo-50/40 dark:border-indigo-400/50 dark:bg-indigo-500/10'
                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-white/8 dark:bg-[#12151B] dark:hover:bg-[#171B23]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{art.category}</span>
                      <span>Impact: {art.impactLevel}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                      {art.headline}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-500 dark:text-slate-400">
                        {art.source} · {art.timestamp}
                      </span>
                      <DirectionIndicator direction={art.sentiment} compact />
                    </div>
                  </button>
                );
              })
            )}
          </section>

          {/* News Analysis Panel */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-white/8 dark:bg-[#12151B]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-white/8">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {activeArticle.category} · {activeArticle.source} · {activeArticle.timestamp}
              </div>
              <DirectionIndicator direction={activeArticle.sentiment} />
            </div>

            <h2 className="mt-4 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {activeArticle.headline}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {activeArticle.summary}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Possible Positive Implications
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {activeArticle.positiveImplications.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Possible Negative Implications
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {activeArticle.negativeImplications.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="mb-3 text-xs font-semibold text-slate-900 dark:text-white">
                Interactive Event Impact Map
              </h3>
              <EventImpactMap
                article={activeArticle}
                onSelectSymbol={(sym) => navigate(`/stocks/${sym}`)}
              />
            </div>

            <div className="mt-5 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-white/8 dark:bg-[#161A22] dark:text-slate-400">
              <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                <strong>Uncertainty & Limitations:</strong> {activeArticle.uncertaintyNote}
              </span>
            </div>
          </section>
        </div>
      </div>
    </PageTransition>
  );
};
