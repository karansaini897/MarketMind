import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, HelpCircle, Newspaper, RefreshCw, Sparkles } from 'lucide-react';
import { getMarketOverview, getNewsFeed } from '../services/marketService';
import { requestNewsSentiment, type NewsSentimentItem } from '../services/analystService';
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

  const initialId = searchParams.get('article') ?? articles[0].id;
  const [category, setCategory] = useState<'All' | NewsArticle['category']>('All');
  const [sentimentFilter, setSentimentFilter] = useState<'All' | Direction>('All');
  const [selectedId, setSelectedId] = useState(initialId);
  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [aiScores, setAiScores] = useState<Record<string, NewsSentimentItem>>({});

  const handleScoreWithGemini = async () => {
    setScoring(true);
    setScoreError(null);
    const res = await requestNewsSentiment(
      articles.map((a) => ({ id: a.id, headline: a.headline, summary: a.summary }))
    );
    setScoring(false);
    if (res.ok) {
      const next: Record<string, NewsSentimentItem> = {};
      for (const item of res.data.items) {
        next[item.id] = item;
      }
      setAiScores(next);
      pushToast({
        type: 'success',
        title: 'Gemini sentiment scoring complete',
        description: `Scored ${res.data.items.length} headlines with rationale and entity tags.`,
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
        <div className="flex flex-col justify-between gap-3 border-b border-[rgba(11,16,32,0.08)] pb-4 sm:flex-row sm:items-end dark:border-[rgba(155,177,215,0.12)]">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
                News & Event Intelligence
              </h1>
              <AISignalTag label="Editorial Synthesis" compact />
            </div>
            <p className="mt-1 text-sm text-[#465570] dark:text-[#A5B1C7]">
              Sample briefings mapped across sector exposure; score live tone, rationales, and entities with Gemini.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleScoreWithGemini()}
              disabled={scoring}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[#F16BC8]/45 bg-[#F16BC8]/12 px-3 text-xs font-semibold text-[#B41E8A] transition-colors hover:bg-[#F16BC8]/20 disabled:opacity-60 whitespace-nowrap dark:text-[#F16BC8]"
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

        {/* Editorial Sentiment Ribbon + Macro Trend */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-4 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                Briefing Sentiment Balance
              </h2>
              <span className="font-mono-tabular text-[11px] text-[#6E7D96] dark:text-[#697790]">
                {articles.length} sample items
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  {sentimentCounts.bull}
                </div>
                <div className="text-[11px] text-[#465570] dark:text-[#A5B1C7]">Constructive</div>
              </div>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-amber-600 dark:text-amber-400">
                  {sentimentCounts.neut}
                </div>
                <div className="text-[11px] text-[#465570] dark:text-[#A5B1C7]">Mixed / Neutral</div>
              </div>
              <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-3">
                <div className="font-mono-tabular text-lg font-bold text-rose-600 dark:text-rose-400">
                  {sentimentCounts.bear}
                </div>
                <div className="text-[11px] text-[#465570] dark:text-[#A5B1C7]">Cautious</div>
              </div>
            </div>

            <p className="mt-4 border-t border-[rgba(11,16,32,0.08)] pt-3 text-xs leading-relaxed text-[#6E7D96] dark:border-[rgba(155,177,215,0.1)] dark:text-[#A5B1C7]">
              Headlines in this demo are illustrative sample briefings designed to demonstrate event-to-sector attribution.
            </p>
          </section>

          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-5 lg:col-span-8 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <h2 className="font-display text-sm font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
              Simulated Sentiment Trajectory Over Time
            </h2>
            <div className="mt-2">
              <SentimentTimelineChart data={overview.sentiment.timeline} />
            </div>
          </section>
        </div>

        {/* Category & Sentiment Filter Bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-3.5 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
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
                      ? 'bg-[#3478F6] text-white'
                      : 'text-[#465570] hover:bg-[#EDF2FA] dark:text-[#A5B1C7] dark:hover:bg-[#131E33]'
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
              <div className="rounded-xl border border-dashed border-[rgba(11,16,32,0.16)] bg-white p-8 text-center text-xs text-[#6E7D96] dark:border-[rgba(155,177,215,0.18)] dark:bg-[#10182B] dark:text-[#A5B1C7]">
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
                    className={`w-full cursor-pointer rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? 'border-[#3478F6]/60 bg-[#3478F6]/[0.07] dark:border-[#4CA5FF]/60 dark:bg-[#131E33]'
                        : 'border-[rgba(11,16,32,0.09)] bg-white hover:bg-[#EDF2FA] dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B] dark:hover:bg-[#131E33]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E7D96] dark:text-[#697790]">
                      <span className="font-mono-tabular">
                        {idx === 0 ? 'LEAD BRIEF · ' : ''}
                        {art.category}
                      </span>
                      <span>Impact: {art.impactLevel}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold leading-snug text-[#0A1020] dark:text-[#F5F7FF]">
                      {art.headline}
                    </h3>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#6E7D96] dark:text-[#A5B1C7]">
                        {art.source} · {art.timestamp}
                      </span>
                      <div className="flex items-center gap-2">
                        {aiScores[art.id] && (
                          <span className="font-mono-tabular text-[10px] font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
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
          <section className="rounded-xl border border-[rgba(11,16,32,0.09)] bg-white p-6 lg:col-span-7 dark:border-[rgba(155,177,215,0.13)] dark:bg-[#10182B]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(11,16,32,0.08)] pb-4 dark:border-[rgba(155,177,215,0.12)]">
              <div className="flex items-center gap-2 text-xs text-[#6E7D96] dark:text-[#A5B1C7]">
                <Newspaper className="h-3.5 w-3.5 text-[#4CA5FF]" />
                <span>
                  {activeArticle.category} · {activeArticle.source} · {activeArticle.timestamp}
                </span>
              </div>
              <DirectionIndicator direction={activeArticle.sentiment} />
            </div>

            <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-[#0A1020] dark:text-[#F5F7FF]">
              {activeArticle.headline}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#465570] dark:text-[#A5B1C7]">
              {activeArticle.summary}
            </p>

            {aiScores[activeArticle.id] && (
              <div className="mt-4 rounded-xl border border-[#F16BC8]/35 bg-[#F16BC8]/8 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#B41E8A] dark:text-[#F16BC8]">
                    Gemini Sentiment Score: {aiScores[activeArticle.id].score >= 0 ? '+' : ''}
                    {aiScores[activeArticle.id].score.toFixed(2)} ({aiScores[activeArticle.id].label})
                  </span>
                  <span className="text-[10px] text-[#6E7D96] dark:text-[#A5B1C7]">
                    AI-generated, not advice
                  </span>
                </div>
                <p className="mt-1.5 text-[#465570] dark:text-[#F5F7FF]/90">
                  {aiScores[activeArticle.id].rationale}
                </p>
                {aiScores[activeArticle.id].entities.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {aiScores[activeArticle.id].entities.map((ent) => (
                      <span
                        key={ent}
                        className="rounded-md border border-[#F16BC8]/30 bg-white/70 px-2 py-0.5 font-mono-tabular text-[10px] text-[#0A1020] dark:bg-[#10182B] dark:text-[#F5F7FF]"
                      >
                        {ent}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Constructive Market Channels
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#465570] dark:text-[#A5B1C7]">
                  {activeArticle.positiveImplications.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-rose-500/25 bg-rose-500/8 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Counter-Risks & Priced-In Caveats
                </div>
                <ul className="mt-2 space-y-1.5 text-xs text-[#465570] dark:text-[#A5B1C7]">
                  {activeArticle.negativeImplications.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#0A1020] dark:text-[#F5F7FF]">
                  Interactive Event Impact Map
                </h3>
                <AISignalTag label="Sector Transmission" compact />
              </div>
              <EventImpactMap
                article={activeArticle}
                onSelectSymbol={(sym) => navigate(`/stocks/${sym}`)}
              />
            </div>

            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-[rgba(11,16,32,0.08)] bg-[#EDF2FA]/70 p-3.5 text-xs text-[#465570] dark:border-[rgba(155,177,215,0.12)] dark:bg-[#131E33] dark:text-[#A5B1C7]">
              <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <span>
                <strong className="text-[#0A1020] dark:text-[#F5F7FF]">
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
