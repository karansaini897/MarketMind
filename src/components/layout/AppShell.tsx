import React, { useMemo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Bell,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  HelpCircle,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Newspaper,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getMarketIndices, getMarketOverview, getStockList } from '../../services/marketService';
import { formatINR } from '../../utils/formatters';
import { OriginAwareMenu, SearchExpand, ToastViewport, useMotionEnabled } from '../motion/MotionPrimitives';
import { BrandLogo } from '../ui/BrandLogo';
import { CommandPalette } from './CommandPalette';

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/markets', label: 'Markets', icon: Activity },
  { to: '/explorer', label: 'Stock Explorer', icon: Compass },
  { to: '/predictions', label: 'AI Predictions', icon: Sparkles },
  { to: '/news', label: 'News Intelligence', icon: Newspaper },
  { to: '/models', label: 'Model Arena', icon: Cpu },
  { to: '/risk', label: 'Risk Intelligence', icon: ShieldAlert },
  { to: '/simulator', label: 'Scenario Simulator', icon: Sliders },
  { to: '/portfolio', label: 'Portfolio Lab', icon: Briefcase },
  { to: '/history', label: 'Prediction History', icon: History },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    preferences,
    toggleTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    setCommandOpen,
    notifications,
    markAllNotificationsRead,
  } = useApp();
  const motionEnabled = useMotionEnabled();
  const navigate = useNavigate();
  const location = useLocation();
  const overview = getMarketOverview();

  const [quickQuery, setQuickQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const quickResults = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return [];
    const stocks = getStockList()
      .filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
      .map((s) => ({
        id: `/stocks/${s.symbol}`,
        title: `${s.symbol} · ${s.name}`,
        subtitle: s.sector,
        badge: formatINR(s.price),
      }));
    const indices = getMarketIndices()
      .filter((idx) => idx.symbol.toLowerCase().includes(q))
      .map((idx) => ({
        id: `/markets?index=${idx.id}`,
        title: idx.symbol,
        subtitle: idx.name,
      }));
    const pages = NAV_ITEMS.filter((p) => p.label.toLowerCase().includes(q)).map((p) => ({
      id: p.to,
      title: p.label,
      subtitle: 'Dashboard section',
    }));
    return [...stocks, ...indices, ...pages];
  }, [quickQuery]);

  const currentTitle = useMemo(() => {
    if (location.pathname.startsWith('/stocks/')) {
      return `Stock Intelligence · ${location.pathname.replace('/stocks/', '')}`;
    }
    if (location.pathname.startsWith('/settings')) return 'Settings & Documentation';
    const found = NAV_ITEMS.find((n) => location.pathname.startsWith(n.to));
    return found ? found.label : 'Market Overview';
  }, [location.pathname]);

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3.5 dark:border-white/8">
          <button
            type="button"
            onClick={() => {
              navigate('/');
              setMobileNavOpen(false);
            }}
            aria-label="MARKETMIND Home"
            className="cursor-pointer rounded-md p-1 focus-visible:outline-2 focus-visible:outline-indigo-500"
          >
            <BrandLogo collapsed={sidebarCollapsed} />
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 lg:inline-flex dark:hover:bg-white/8 dark:hover:text-slate-200"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-slate-500 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Primary application navigation" className="space-y-0.5 p-2.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileNavOpen(false)}
                title={sidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-indigo-600 dark:text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId={motionEnabled ? 'sidebar-active-bg' : undefined}
                        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                        className="absolute inset-0 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 dark:ring-1 dark:ring-indigo-400/25"
                      />
                    )}
                    <Icon className="relative z-10 h-4 w-4 shrink-0" />
                    {!sidebarCollapsed && <span className="relative z-10 truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-1 border-t border-slate-200 p-2.5 dark:border-white/8">
        <NavLink
          to="/settings"
          onClick={() => setMobileNavOpen(false)}
          title={sidebarCollapsed ? 'Settings' : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100'
            }`
          }
        >
          <Settings className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>Settings</span>}
        </NavLink>

        <NavLink
          to="/settings?tab=help"
          onClick={() => setMobileNavOpen(false)}
          title={sidebarCollapsed ? 'Help & Docs' : undefined}
          className="flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-100"
        >
          <HelpCircle className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>Help & Docs</span>}
        </NavLink>

        <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-200/80 bg-slate-50/70 p-2 dark:border-white/8 dark:bg-[#161A22]">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/src/assets/images/avatar_analyst_user_1797457774853.jpg"
              alt="Research Analyst profile"
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-white/15"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Aarav Mehta
                </div>
                <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                  Demo Workspace
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
              className="cursor-pointer rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F8FA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen dark:border-white/8 dark:bg-[#0F1218] ${
          sidebarCollapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 bg-black/55"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 h-full w-64 border-r border-slate-200 bg-white dark:border-white/10 dark:bg-[#0F1218]"
            >
              {SidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-white/8 dark:bg-[#0B0D11]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 lg:hidden dark:border-white/10 dark:text-slate-300"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <span>Market: {overview.sessionStatus} (Simulated)</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="cursor-pointer font-mono-tabular text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Press / or ⌘K
              </button>
            </div>

            <SearchExpand
              query={quickQuery}
              onQueryChange={setQuickQuery}
              results={quickResults}
              onSelect={(route) => navigate(route)}
              onOpenCommandPalette={() => setCommandOpen(true)}
            />

            {/* Notifications with OriginAwareMenu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Open notifications"
                aria-expanded={notifOpen}
                className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-[#161A22] dark:text-slate-300 dark:hover:bg-[#1E232E]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="sr-only">{unreadCount} unread notifications</span>
                )}
              </button>

              <OriginAwareMenu
                open={notifOpen}
                onClose={() => setNotifOpen(false)}
                origin="top-right"
                className="w-80 p-2"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-2 dark:border-white/8">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Intelligence Alerts (Demo)
                  </span>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="cursor-pointer text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Mark all read
                  </button>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-white/5">
                  {notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(n.route);
                        }}
                        className="w-full cursor-pointer rounded-lg p-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-white/5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-medium ${
                              n.read
                                ? 'text-slate-600 dark:text-slate-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {n.title}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {n.detail}
                        </p>
                        <span className="mt-1 block font-mono-tabular text-[10px] text-slate-400">
                          {n.timestamp}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </OriginAwareMenu>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Toggle ${preferences.theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-white/10 dark:bg-[#161A22] dark:text-slate-300 dark:hover:bg-[#1E232E]"
            >
              {preferences.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {/* User Avatar with OriginAwareMenu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((v) => !v)}
                aria-label="Open workspace profile menu"
                aria-expanded={userMenuOpen}
                className="flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-slate-200 dark:border-white/10"
              >
                <img
                  src="/src/assets/images/avatar_analyst_user_1797457774853.jpg"
                  alt="Analyst avatar"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </button>

              <OriginAwareMenu
                open={userMenuOpen}
                onClose={() => setUserMenuOpen(false)}
                origin="top-right"
                className="w-56 p-1.5"
              >
                <div className="border-b border-slate-100 px-3 py-2 dark:border-white/8">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Aarav Mehta
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Simulated Research Session
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/portfolio');
                  }}
                  className="mt-1 flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  Portfolio Lab
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/settings');
                  }}
                  className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  Preferences & Watchlist
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/');
                  }}
                  className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/5"
                >
                  Product Landing Page
                </button>
              </OriginAwareMenu>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      <CommandPalette />
      <ToastViewport />
    </div>
  );
};
