import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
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
  Scale,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { getMarketIndices, getMarketOverview, getStockList } from '../../services/marketService';
import { formatINR } from '../../utils/formatters';
import {
  IntelligencePulse,
  OriginAwareMenu,
  SearchExpand,
  ToastViewport,
  useMotionEnabled,
} from '../motion/MotionPrimitives';
import { BrandLogo } from '../ui/BrandLogo';
import { DataSourceBadge } from '../ui/DataSourceBadge';
const GuidedTour = lazy(() =>
  import('../ui/GuidedTour').then((m) => ({ default: m.GuidedTour }))
);
const CommandPalette = lazy(() =>
  import('./CommandPalette').then((m) => ({ default: m.CommandPalette }))
);

interface NavGroup {
  group: string;
  items: { to: string; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    group: 'MARKET',
    items: [
      { to: '/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/markets', label: 'Markets', icon: Activity },
      { to: '/explorer', label: 'Stock Explorer', icon: Compass },
    ],
  },
  {
    group: 'INTELLIGENCE',
    items: [
      { to: '/stockmatch', label: 'AI StockMatch', icon: Scale },
      { to: '/predictions', label: 'AI Predictions', icon: Sparkles },
      { to: '/news', label: 'News Intelligence', icon: Newspaper },
      { to: '/models', label: 'Model Arena', icon: Cpu },
    ],
  },
  {
    group: 'ANALYSIS',
    items: [
      { to: '/risk', label: 'Risk Intelligence', icon: ShieldAlert },
      { to: '/simulator', label: 'Scenario Simulator', icon: Sliders },
      { to: '/portfolio', label: 'Portfolio Lab', icon: Briefcase },
      { to: '/history', label: 'Prediction History', icon: History },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    preferences,
    toggleTheme,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    commandOpen,
    setCommandOpen,
    notifications,
    markAllNotificationsRead,
  } = useApp();
  const { user, openAuthModal } = useAuth();
  const motionEnabled = useMotionEnabled();
  const navigate = useNavigate();
  const location = useLocation();
  const overview = getMarketOverview();

  const [quickQuery, setQuickQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [commandMounted, setCommandMounted] = useState(false);

  useEffect(() => {
    if (commandOpen) setCommandMounted(true);
  }, [commandOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      } else if (e.key === '/' && !isInput && !commandOpen) {
        e.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, setCommandOpen]);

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
    const pages = ALL_NAV_ITEMS.filter((p) => p.label.toLowerCase().includes(q)).map((p) => ({
      id: p.to,
      title: p.label,
      subtitle: 'Workspace section',
    }));
    return [...stocks, ...indices, ...pages];
  }, [quickQuery]);

  const currentTitle = useMemo(() => {
    if (location.pathname.startsWith('/stocks/')) {
      return `Stock Intelligence · ${location.pathname.replace('/stocks/', '')}`;
    }
    if (location.pathname.startsWith('/paper')) return 'Paper Trading';
    if (location.pathname.startsWith('/settings')) return 'Settings & Architecture';
    const found = ALL_NAV_ITEMS.find((n) => location.pathname.startsWith(n.to));
    return found ? found.label : 'Market Overview';
  }, [location.pathname]);

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="flex flex-col overflow-y-auto">
        <div className="flex h-13 shrink-0 items-center justify-between border-b border-[rgba(28,25,21,0.08)] px-3.5 dark:border-[rgba(244,239,229,0.12)]">
          <button
            type="button"
            onClick={() => {
              navigate('/');
              setMobileNavOpen(false);
            }}
            aria-label="MarketPulse AI Home"
            className="cursor-pointer rounded-md p-1 focus-visible:outline-2 focus-visible:outline-[#2563EB]"
          >
            <BrandLogo collapsed={sidebarCollapsed} />
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[#635B50] transition-colors hover:bg-[#EBE6DA] hover:text-[#1C1915] lg:inline-flex dark:text-[#9D9587] dark:hover:bg-[#312D27] dark:hover:text-[#F4EFE5]"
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
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#474139] lg:hidden dark:text-[#C6BEB0]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav aria-label="Primary application navigation" className="space-y-4 px-2.5 py-3">
          {NAV_GROUPS.map((section) => (
            <div key={section.group} className="space-y-0.5">
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1 text-[10px] font-semibold tracking-[0.12em] text-[#635B50] dark:text-[#9D9587]">
                  {section.group}
                </div>
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    data-tour={item.to === '/stockmatch' ? 'nav-stockmatch' : undefined}
                    onClick={() => setMobileNavOpen(false)}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-[#2563EB] dark:text-[#F4EFE5]'
                          : 'text-[#474139] hover:bg-[#EBE6DA] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:bg-[#282520] dark:hover:text-[#F4EFE5]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId={motionEnabled ? 'sidebar-active-bg' : undefined}
                            transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                            className="absolute inset-0 rounded-lg bg-[#2563EB]/10 ring-1 ring-[#2563EB]/20 dark:bg-[#282520] dark:ring-[#60A5FA]/30"
                          />
                        )}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-[#2563EB] dark:bg-[#60A5FA]"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-4 w-4 shrink-0 ${
                            isActive ? 'text-[#2563EB] dark:text-[#60A5FA]' : ''
                          }`}
                        />
                        {!sidebarCollapsed && (
                          <span className="relative z-10 min-w-0 flex-1 truncate">
                            {item.label}
                          </span>
                        )}
                        {isActive && !sidebarCollapsed && (
                          <span
                            aria-hidden="true"
                            className="relative z-10 h-1.5 w-1.5 shrink-0 rounded-full bg-[#9A7420] dark:bg-[#D9B15C]"
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-1 border-t border-[rgba(28,25,21,0.08)] p-2.5 dark:border-[rgba(244,239,229,0.12)]">
        {!sidebarCollapsed && (
          <div className="px-2.5 pb-0.5 text-[10px] font-semibold tracking-[0.12em] text-[#635B50] dark:text-[#9D9587]">
            WORKSPACE
          </div>
        )}
        <NavLink
          to="/paper"
          onClick={() => setMobileNavOpen(false)}
          title={sidebarCollapsed ? 'Paper Trading' : undefined}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#282520] dark:text-[#F4EFE5]'
                : 'text-[#474139] hover:bg-[#EBE6DA] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:bg-[#282520] dark:hover:text-[#F4EFE5]'
            }`
          }
        >
          <Wallet className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>Paper Trading</span>}
        </NavLink>
        <NavLink
          to="/settings"
          onClick={() => setMobileNavOpen(false)}
          title={sidebarCollapsed ? 'Settings' : undefined}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-[#282520] dark:text-[#F4EFE5]'
                : 'text-[#474139] hover:bg-[#EBE6DA] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:bg-[#282520] dark:hover:text-[#F4EFE5]'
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
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-[#474139] transition-colors hover:bg-[#EBE6DA] hover:text-[#1C1915] whitespace-nowrap dark:text-[#C6BEB0] dark:hover:bg-[#282520] dark:hover:text-[#F4EFE5]"
        >
          <HelpCircle className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && <span>Help & Docs</span>}
        </NavLink>

        <div className="mt-2 flex items-center justify-between rounded-lg border border-[rgba(28,25,21,0.08)] bg-[#EBE6DA]/70 p-2 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#201E1A]">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src="/src/assets/images/avatar_analyst_user_1797457774853.jpg"
              alt="Research Analyst profile"
              referrerPolicy="no-referrer"
              className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-[rgba(244,239,229,0.22)]"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                  Aarav Mehta
                </div>
                <div className="truncate text-[10px] text-[#635B50] dark:text-[#9D9587]">
                  NSE Research Workspace
                </div>
              </div>
            )}
          </div>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
              className="cursor-pointer rounded-md p-1.5 text-[#474139] transition-colors hover:bg-[#FCFBF7] hover:text-[#1C1915] dark:text-[#C6BEB0] dark:hover:bg-[#312D27] dark:hover:text-[#F4EFE5]"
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
    <div className="flex min-h-screen bg-[#F6F3EC] text-[#1C1915] dark:bg-[#141311] dark:text-[#F4EFE5]">
      {/* Desktop Deep Navy Rail */}
      <aside
        className={`hidden shrink-0 border-r border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen dark:border-[rgba(244,239,229,0.12)] dark:bg-[#1A1815] ${
          sidebarCollapsed ? 'w-[64px]' : 'w-56'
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
              className="fixed inset-0 bg-[#141311]/70"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 h-full w-60 border-r border-[rgba(28,25,21,0.1)] bg-[#FCFBF7] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#1A1815]"
            >
              {SidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-4 border-b border-[rgba(28,25,21,0.09)] bg-[#FCFBF7] px-4 sm:px-6 dark:border-[rgba(244,239,229,0.12)] dark:bg-[#141311]">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[rgba(28,25,21,0.12)] text-[#474139] lg:hidden dark:border-[rgba(244,239,229,0.14)] dark:text-[#C6BEB0]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="truncate font-display text-sm font-semibold tracking-tight text-[#1C1915] dark:text-[#F4EFE5]">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="hidden md:flex items-center gap-2 text-xs text-[#635B50] dark:text-[#9D9587] whitespace-nowrap">
              <div data-tour="data-source">
                <DataSourceBadge />
              </div>
              <span className="hidden xl:inline text-[11px]">NSE {overview.sessionStatus}</span>
              <span aria-hidden="true" className="hidden xl:inline">/</span>
              <button
                type="button"
                data-tour="command-bar"
                onClick={() => setCommandOpen(true)}
                aria-label="Open command bar"
                className="cursor-pointer rounded-md border border-[rgba(28,25,21,0.12)] px-1.5 py-0.5 font-mono-tabular text-[11px] text-[#474139] transition-colors hover:border-[#2563EB]/50 hover:text-[#2563EB] dark:border-[rgba(244,239,229,0.16)] dark:text-[#C6BEB0] dark:hover:text-[#60A5FA]"
              >
                ⌘K
              </button>
            </div>

            <SearchExpand
              query={quickQuery}
              onQueryChange={setQuickQuery}
              results={quickResults}
              onSelect={(route) => navigate(route)}
              onOpenCommandPalette={() => setCommandOpen(true)}
            />

            {/* Notifications with IntelligencePulse & OriginAwareMenu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Open notifications"
                aria-expanded={notifOpen}
                className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] text-[#474139] transition-colors hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A] dark:text-[#C6BEB0] dark:hover:bg-[#312D27]"
              >
                {unreadCount > 0 && <IntelligencePulse triggerKey={unreadCount} color="pink" />}
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <>
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#EC72C5]"
                    />
                    <span className="sr-only">{unreadCount} unread notifications</span>
                  </>
                )}
              </button>

              <OriginAwareMenu
                open={notifOpen}
                onClose={() => setNotifOpen(false)}
                origin="top-right"
                className="w-80 p-2"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-2.5 py-2 dark:border-[rgba(244,239,229,0.1)]">
                  <span className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Intelligence Alerts (Demo)
                  </span>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="cursor-pointer text-[11px] text-[#2563EB] hover:underline dark:text-[#60A5FA]"
                  >
                    Mark all read
                  </button>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-[rgba(244,239,229,0.08)]">
                  {notifications.map((n) => (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate(n.route);
                        }}
                        className="w-full cursor-pointer rounded-lg p-2.5 text-left transition-colors hover:bg-[#EBE6DA] dark:hover:bg-[#312D27]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-medium ${
                              n.read
                                ? 'text-[#474139] dark:text-[#C6BEB0]'
                                : 'text-[#1C1915] dark:text-[#F4EFE5]'
                            }`}
                          >
                            {n.title}
                          </span>
                          {!n.read && (
                            <span className="text-[10px] font-medium text-[#EC72C5]">New</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                          {n.detail}
                        </p>
                        <span className="mt-1 block font-mono-tabular text-[10px] text-[#635B50] dark:text-[#9D9587]">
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
              onClick={openAuthModal}
              className={`hidden h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors sm:inline-flex ${
                user
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
                  : 'border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] text-[#474139] hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A] dark:text-[#C6BEB0] dark:hover:bg-[#312D27]'
              }`}
            >
              <span className="max-w-[120px] truncate">
                {user ? user.email : 'Sign in · Demo'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Toggle ${preferences.theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[rgba(28,25,21,0.12)] bg-[#FCFBF7] text-[#474139] transition-colors hover:bg-[#EBE6DA] dark:border-[rgba(244,239,229,0.14)] dark:bg-[#201E1A] dark:text-[#C6BEB0] dark:hover:bg-[#312D27]"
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
                className="flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-[rgba(28,25,21,0.12)] dark:border-[rgba(244,239,229,0.18)]"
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
                <div className="border-b border-slate-100 px-3 py-2 dark:border-[rgba(244,239,229,0.1)]">
                  <div className="text-xs font-semibold text-[#1C1915] dark:text-[#F4EFE5]">
                    Aarav Mehta
                  </div>
                  <div className="text-[11px] text-[#635B50] dark:text-[#C6BEB0]">
                    Research Analyst Session
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/portfolio');
                  }}
                  className="mt-1 flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs text-[#474139] hover:bg-[#EBE6DA] dark:text-[#C6BEB0] dark:hover:bg-[#312D27] dark:hover:text-[#F4EFE5]"
                >
                  Portfolio Lab
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/settings');
                  }}
                  className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs text-[#474139] hover:bg-[#EBE6DA] dark:text-[#C6BEB0] dark:hover:bg-[#312D27] dark:hover:text-[#F4EFE5]"
                >
                  Preferences & Watchlist
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/');
                  }}
                  className="flex w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-xs text-[#474139] hover:bg-[#EBE6DA] dark:text-[#C6BEB0] dark:hover:bg-[#312D27] dark:hover:text-[#F4EFE5]"
                >
                  Landing Page
                </button>
              </OriginAwareMenu>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="border-t border-[rgba(28,25,21,0.08)] bg-[#EFECE3] px-4 py-3 text-center text-[11px] text-[#635B50] sm:px-6 dark:border-[rgba(244,239,229,0.1)] dark:bg-[#1A1815] dark:text-[#9D9587]">
          <span>
            Educational research tool. Not investment advice. Not SEBI-registered.
          </span>
          <span className="mx-2 hidden sm:inline" aria-hidden="true">·</span>
          <span className="block sm:inline mt-0.5 sm:mt-0">
            Verify prices and disclosures with official NSE/BSE filings before making financial decisions.
          </span>
        </footer>
      </div>

      {(commandMounted || commandOpen) && (
        <Suspense fallback={null}>
          <CommandPalette />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <GuidedTour />
      </Suspense>
      <ToastViewport />
    </div>
  );
};
