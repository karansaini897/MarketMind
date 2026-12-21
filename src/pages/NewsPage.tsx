import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, HelpCircle, Newspaper, RefreshCw, Sparkles } from 'lucide-react';
import { getMarketOverview, getNewsFeed, getStockList } from '../services/marketService';
import {
  fetchGroundedNews,
  type GroundedNewsArticle,
  type NewsSentimentItem,
} from '../services/analystService';
import {
  getAllCachedSentiments,
  normalizeDateKey,
  partitionCachedHeadlines,
  upsertSentiments,
} from '../services/sentiment/sentimentStore';
import { defaultSentimentProvider } from '../services/sentiment/geminiSentimentProvider';
import type { Direction, NewsArticle } from '../types/market';
import { PageTransition, TabPillGuide } from '../components/motion/MotionPrimitives';
import { EventImpactMap, SentimentTimelineChart } from '../components/charts/DataVisuals';
import { AISignalTag, DirectionIndicator } from '../components/ui/SignalBadges';
import { useApp } from '../context/AppContext';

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
  const { pushToast } = useApp();
  const articles = getNewsFeed();
  const overview = getMarketOverview();
  const stocks = useMemo(() => getStockList(), []);

  const initialId = searchParams.get('article') ?? articles[0].id;
  const [symbolFilter, setSymbolFilter] = useState(searchParams.get('symbol')?.toUpperCase() ?? '');
  const [liveNews, setLiveNews] = useState<GroundedNewsArticle[]>([]);
  const [feedSource, setFeedSource] = useState<'live' | 'sample'>('sample');
  const [feedNote, setFeedNote] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);

  const [category, setCategory] = useState<'All' | NewsArticle['category']>('All');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Direction>('All');
  const [selectedId, setSelectedId] = useState(initialId);
  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [aiScores, setAiScores] = useState<Record<string, NewsSentimentItem>>(() => {
    const map: Record<string, NewsSentimentItem> = {};
    for (const item of getAllCachedSentiments()) {
      map[item.id] = {
        id: item.id,
        score: item.score,
        label: item.label,
        rationale: item.rationale,
        entities: item.entities,
      };
    }
    return map;
  });

  useEffect(() => {
    let active = true;
    setLiveLoading(true);
    fetchGroundedNews(symbolFilter || undefined).then((res) => {
      if (!active) return;
      setLiveLoading(false);
      setLiveNews(res.items);
      setFeedSource(res.source);
      setFeedNote(res.reason ?? null);
    });
    return () => {
      active = false;
    };
  }, [symbolFilter]);

  const handleScoreWithGemini = async () => {
    setScoring(true);
    setScoreError(null);
    const inputs = articles.map((a) => ({
      id: a.id,
      symbol: a.relatedSymbols[0] ?? 'NIFTY',
      sector: a.affectedSectors[0],
      date: normalizeDateKey(a.timestamp),
      headline: a.headline,
      summary: a.summary,
      source: a.source,
    }));
    const { cached, uncached } = partitionCachedHeadlines(inputs);

    if (uncached.length === 0) {
      setScoring(false);
      pushToast({
        type: 'info',
        title: 'All headlines already cached',
        description: `Loaded ${cached.length} persisted sentiment scores without re-scoring.`,
      });
      return;
    }

    const res = await defaultSentimentProvider.scoreBatch(uncached);
    setScoring(false);
    if (res.ok) {
      upsertSentiments(res.items);
      const next: Record<string, NewsSentimentItem> = { ...aiScores };
      for (const item of [...cached, ...res.items]) {
        next[item.id] = {
          id: item.id,
          score: item.score,
          label: item.label,
          rationale: item.rationale,
          entities: item.entities,
        };
      }
      setAiScores(next);
      pushToast({
        type: 'success',
        title: 'Gemini sentiment scoring complete',
        description: `Scored ${res.items.length} new headlines (${cached.length} loaded from cache).`,
      });
    } else {
      setScoreError(res.error);
      pushToast({
        type: 'warning',
        title: 'AI sentiment unavailable',
        description: res.error,
      });
    }
  };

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
        {/* Editorial Masthead */}
        <div className="flex flex-col justify-between gap-3 border-b border-[rgba(28,25,21,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(244,239,229,0.12)]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
                News & Event Intelligence
              </h1>
              <AISignalTag
                label={feedSource === 'live' ? 'Live Grounded Feed' : 'Sample feed'}
                compact
              />
            </div>
            <p className="mt-1 text-sm text-[#474139] dark:text-[#C6BEB0]">
              {feedSource === 'live'
                ? 'Verified headlines fetched via Google Search grounding alongside editorial transmission analysis.'
                : 'Sample feed mapped across sector exposure; live grounded headlines appear automatically when available.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter live headlines by symbol"
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              className="h-8 rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] px-2.5 text-xs font-medium text-[#1C1915] focus:border-[#2563EB] focus:outline-none dark:border-[rgba(244,239,229,0.15)] dark:bg-[#201E1A] dark:text-[#F4EFE5]"
            >
              <option value="">All Market News</option>
              {stocks.slice(0, 20).map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void handleScoreWithGemini()}
              disabled={scoring}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#EC72C5]/45 bg-[#EC72C5]/12 px-3 text-xs font-semibold text-[#A91E73] transition-colors hover:bg-[#EC72C5]/20 disabled:opacity-60 whitespace-nowrap dark:text-[#EC72C5]"
            >
              {scoring ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {scoring ? 'Scoring...' : 'Score with Gemini'}
            </button>
          </div>
        </div>
        {scoreError && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-300">
            AI unavailable: {scoreError} Showing baseline editorial sentiment labels.
          </div>
        )}

        {/* Live Grounded Headlines Strip */}
        <section
          aria-label="Live grounded headlines"
          className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                {symbolFilter ? `Headlines for ${symbolFilter}` : 'Market Headlines'}
              </h2>
              <span
                className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                  feedSource === 'live'
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                {feedSource === 'live' ? 'LIVE GROUNDED' : 'Sample feed'}
              </span>
            </div>
            <span className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
              {liveLoading
                ? 'Checking live grounded news...'
                : feedSource === 'live'
                  ? `${liveNews.length} verified URLs (30m cache)`
                  : feedNote ?? 'No verified live URLs returned; showing Sample feed below.'}
            </span>
          </div>
          {liveNews.length > 0 && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
              {liveNews.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/50 p-3 text-xs transition-colors hover:border-[#2563EB]/50 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520]"
                >
                  <div className="flex items-start justify-between gap-2 font-semibold text-[#1C1915] group-hover:text-[#2563EB] dark:text-[#F4EFE5] dark:group-hover:text-[#60A5FA]">
                    <span className="line-clamp-2">{item.title}</span>
                    <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-70" />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                    <span className="truncate">{item.source}</span>
                    <span className="font-mono-tabular shrink-0">{item.publishedAt}</span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Editorial Sentiment Ribbon + Macro Trend */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-4 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                Briefing Sentiment Balance
              </h2>
              <span className="font-mono-tabular text-[11px] text-[#635B50] dark:text-[#9D9587]">
                {articles.length} sample items
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {sentimentCounts.bull}
                </div>
                <div className="text-[11px] text-[#474139] dark:text-[#C6BEB0]">Constructive</div>
              </div>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-amber-600 dark:text-amber-400">
                  {sentimentCounts.neut}
                </div>
                <div className="text-[11px] text-[#474139] dark:text-[#C6BEB0]">Mixed / Neutral</div>
              </div>
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-rose-600 dark:text-rose-400">
                  {sentimentCounts.bear}
                </div>
                <div className="text-[11px] text-[#474139] dark:text-[#C6BEB0]">Cautious</div>
              </div>
            </div>

            <p className="mt-4 border-t border-[rgba(28,25,21,0.08)] pt-3 text-xs leading-relaxed text-[#635B50] dark:border-[rgba(244,239,229,0.1)] dark:text-[#C6BEB0]">
              Headlines in this demo are illustrative sample briefings designed to demonstrate event-to-sector attribution.
            </p>
          </section>

          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-5 lg:col-span-8 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <h2 className="font-display text-sm font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
              Simulated Sentiment Trajectory Over Time
            </h2>
            <div className="mt-2">
              <SentimentTimelineChart data={overview.sentiment.timeline} />
            </div>
          </section>
        </div>

        {/* Category & Sentiment Filter Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-3.5 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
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
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#474139] hover:bg-[#EBE6DA] dark:text-[#C6BEB0] dark:hover:bg-[#282520]'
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

        {/* Chronological Timeline Stream + Editorial Deep Analysis */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Chronological Timeline Feed */}
          <section className="space-y-2.5 lg:col-span-5">
            {filtered.length === 0 ? (
              <div className="rounded-md border border-dashed border-[rgba(28,25,21,0.16)] bg-[#FCFBF7] p-8 text-center text-xs text-[#635B50] dark:border-[rgba(244,239,229,0.18)] dark:bg-[#201E1A] dark:text-[#C6BEB0]">
                No simulated articles match this filter combination.
              </div>
            ) : (
              filtered.map((art, idx) => {
                const active = art.id === activeArticle.id;
                return (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setSelectedId(art.id)}
                    className={`w-full cursor-pointer rounded-md border p-4 text-left transition-colors ${
                      active
                        ? 'border-[#2563EB]/60 bg-[#2563EB]/[0.07] dark:border-[#60A5FA]/60 dark:bg-[#282520]'
                        : 'border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A] dark:hover:bg-[#282520]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#635B50] dark:text-[#9D9587]">
                      <span className="font-mono-tabular">
                        {idx === 0 ? 'LEAD BRIEF · ' : ''}
                        {art.category}
                      </span>
                      <span>Impact: {art.impactLevel}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold leading-snug text-[#1C1915] dark:text-[#F4EFE5]">
                      {art.headline}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#635B50] dark:text-[#C6BEB0]">
                        {art.source} · {art.timestamp}
                      </span>
                      <div className="flex items-center gap-2">
                        {aiScores[art.id] && (
                          <span className="font-mono-tabular text-[10px] font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                            AI {aiScores[art.id].score >= 0 ? '+' : ''}
                            {aiScores[art.id].score.toFixed(2)}
                          </span>
                        )}
                        <DirectionIndicator direction={aiScores[art.id]?.label ?? art.sentiment} compact />
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </section>

          {/* Editorial Deep Analysis Panel */}
          <section className="rounded-md border border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] p-6 lg:col-span-7 dark:border-[rgba(244,239,229,0.13)] dark:bg-[#201E1A]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(28,25,21,0.08)] pb-4 dark:border-[rgba(244,239,229,0.12)]">
              <div className="flex items-center gap-2 text-xs text-[#635B50] dark:text-[#C6BEB0]">
                <Newspaper className="h-3.5 w-3.5 text-[#60A5FA]" />
                <span>
                  {activeArticle.category} · {activeArticle.source} · {activeArticle.timestamp}
                </span>
              </div>
              <DirectionIndicator direction={activeArticle.sentiment} />
            </div>

            <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
              {activeArticle.headline}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#474139] dark:text-[#C6BEB0]">
              {activeArticle.summary}
            </p>

            {aiScores[activeArticle.id] && (
              <div className="mt-4 rounded-md border border-[#EC72C5]/35 bg-[#EC72C5]/8 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#A91E73] dark:text-[#EC72C5]">
                    Gemini Sentiment Score: {aiScores[activeArticle.id].score >= 0 ? '+' : ''}
                    {aiScores[activeArticle.id].score.toFixed(2)} ({aiScores[activeArticle.id].label})
                  </span>
                  <span className="text-[10px] text-[#635B50] dark:text-[#C6BEB0]">
                    AI-generated, not advice
                  </span>
                </div>
                <p className="mt-1.5 text-[#474139] dark:text-[#F4EFE5]/90">
                  {aiScores[activeArticle.id].rationale}
                </p>
                {aiScores[activeArticle.id].entities.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {aiScores[activeArticle.id].entities.map((ent) => (
                      <span
                        key={ent}
                        className="rounded-md border border-[#EC72C5]/30 bg-white/70 px-2 py-0.5 font-mono-tabular text-[10px] text-[#1C1915] dark:bg-[#201E1A] dark:text-[#F4EFE5]"
                      >
                        {ent}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-md border border-emerald-500/25 bg-emerald-500/8 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Constructive Market Channels
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#474139] dark:text-[#C6BEB0]">
                  {activeArticle.positiveImplications.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-rose-500/25 bg-rose-500/8 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Counter-Risks & Priced-In Caveats
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#474139] dark:text-[#C6BEB0]">
                  {activeArticle.negativeImplications.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Interactive Event Impact Map
                </h3>
                <AISignalTag label="Sector Transmission" compact />
              </div>
              <EventImpactMap
                article={activeArticle}
                onSelectSymbol={(sym) => navigate(`/stocks/${sym}`)}
              />
            </div>

            <div className="mt-5 flex items-start gap-2.5 rounded-md border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-3.5 text-xs text-[#474139] dark:border-[rgba(244,239,229,0.12)] dark:bg-[#282520] dark:text-[#C6BEB0]">
              <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                <strong className="text-[#1C1915] dark:text-[#F4EFE5]">
                  Market Expectation & Uncertainty Note:
                </strong>{' '}
                {activeArticle.uncertaintyNote} Price reactions depend on whether outcomes beat or miss existing consensus pricing.
              </span>
            </div>
          </section>
        </div>
      </div>
    </PageTransition>
  );
};
