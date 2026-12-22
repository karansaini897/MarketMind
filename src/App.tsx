import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { PaperProvider, usePaper } from './context/PaperContext';
import { AuthModal } from './components/auth/AuthModal';
import { AppShell } from './components/layout/AppShell';

const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const PaperOrderDrawer = lazy(() =>
  import('./components/paper/PaperOrderDrawer').then((m) => ({ default: m.PaperOrderDrawer }))
);

const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage }))
);
const MarketsPage = lazy(() =>
  import('./pages/MarketsPage').then((m) => ({ default: m.MarketsPage }))
);
const ExplorerPage = lazy(() =>
  import('./pages/ExplorerPage').then((m) => ({ default: m.ExplorerPage }))
);
const StockDetailPage = lazy(() =>
  import('./pages/StockDetailPage').then((m) => ({ default: m.StockDetailPage }))
);
const StockMatchPage = lazy(() =>
  import('./pages/StockMatchPage').then((m) => ({ default: m.StockMatchPage }))
);
const PredictionsPage = lazy(() =>
  import('./pages/PredictionsPage').then((m) => ({ default: m.PredictionsPage }))
);
const NewsPage = lazy(() =>
  import('./pages/NewsPage').then((m) => ({ default: m.NewsPage }))
);
const ModelArenaPage = lazy(() =>
  import('./pages/ModelArenaPage').then((m) => ({ default: m.ModelArenaPage }))
);
const RiskPage = lazy(() =>
  import('./pages/RiskPage').then((m) => ({ default: m.RiskPage }))
);
const SimulatorPage = lazy(() =>
  import('./pages/SimulatorPage').then((m) => ({ default: m.SimulatorPage }))
);
const PortfolioLabPage = lazy(() =>
  import('./pages/PortfolioLabPage').then((m) => ({ default: m.PortfolioLabPage }))
);
const PredictionHistoryPage = lazy(() =>
  import('./pages/PredictionHistoryPage').then((m) => ({ default: m.PredictionHistoryPage }))
);
const PaperTradingPage = lazy(() =>
  import('./pages/PaperTradingPage').then((m) => ({ default: m.PaperTradingPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const RouteLoadingFallback: React.FC = () => (
  <div className="space-y-4">
    <div className="shimmer-wave h-10 w-64 rounded-lg bg-[#DDD6C6] dark:bg-[#282520]" />
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      <div className="shimmer-wave h-28 rounded-md bg-[#DDD6C6] dark:bg-[#282520]" />
      <div className="shimmer-wave h-28 rounded-md bg-[#DDD6C6] dark:bg-[#282520]" />
      <div className="shimmer-wave h-28 rounded-md bg-[#DDD6C6] dark:bg-[#282520]" />
    </div>
    <div className="shimmer-wave h-80 rounded-md bg-[#DDD6C6] dark:bg-[#282520]" />
  </div>
);

const LazyPaperDrawerMount: React.FC = () => {
  const { drawerRequest } = usePaper();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (drawerRequest) setMounted(true);
  }, [drawerRequest]);

  if (!mounted && !drawerRequest) return null;
  return (
    <Suspense fallback={null}>
      <PaperOrderDrawer />
    </Suspense>
  );
};

const LandingLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-[#141311] px-6 py-16">
    <div className="mx-auto max-w-[1280px] space-y-6">
      <div className="shimmer-wave h-8 w-44 rounded-lg bg-[#201E1A]" />
      <div className="shimmer-wave h-16 max-w-xl rounded-md bg-[#201E1A]" />
      <div className="shimmer-wave h-6 max-w-lg rounded-lg bg-[#201E1A]" />
      <div className="shimmer-wave h-72 rounded-lg bg-[#201E1A]" />
    </div>
  </div>
);

const AppRoutes: React.FC = () => {
  const { preferences } = useApp();

  return (
    <MotionConfig reducedMotion={preferences.reducedMotion ? 'always' : 'user'}>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={
              <Suspense fallback={<LandingLoadingFallback />}>
                <LandingPage />
              </Suspense>
            }
          />
          <Route
            path="/overview"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <OverviewPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/markets"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <MarketsPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/explorer"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ExplorerPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/stocks/:symbol"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <StockDetailPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/stockmatch"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <StockMatchPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/predictions"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PredictionsPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/news"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <NewsPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/models"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <ModelArenaPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/risk"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <RiskPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/simulator"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <SimulatorPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/portfolio"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PortfolioLabPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/history"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PredictionHistoryPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/paper"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <PaperTradingPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route
            path="/settings"
            element={
              <AppShell>
                <Suspense fallback={<RouteLoadingFallback />}>
                  <SettingsPage />
                </Suspense>
              </AppShell>
            }
          />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
        <LazyPaperDrawerMount />
        <AuthModal />
      </BrowserRouter>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <PaperProvider>
          <AppRoutes />
        </PaperProvider>
      </AppProvider>
    </AuthProvider>
  );
}
