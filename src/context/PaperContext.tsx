import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getCandlesBySymbol,
  getDataSourceStatus,
  getStockList,
} from '../services/marketService';
import {
  createLedgerEntry,
  loadLocalLedger,
  saveLocalLedger,
  scoreLedgerEntries,
  syncEntryToServerLedger,
  type LedgerEntry,
} from '../utils/ledger';
import type { ConfidenceTier, Direction, PredictionHorizon } from '../types/market';
import {
  DEFAULT_STARTING_BALANCE,
  PAPER_STORAGE_KEY,
  createInitialPaperState,
  executePaperOrder,
  parsePaperStateJson,
  serializePaperState,
  type LinkedForecast,
  type PaperAccountState,
  type PaperOrder,
  type PaperQuoteSource,
  type PaperSettings,
  type PaperSide,
} from '../utils/paper';
import { useApp } from './AppContext';
import { formatINR } from '../utils/formatters';

export interface OrderDrawerRequest {
  symbol: string;
  side: PaperSide;
  quantity?: number;
}

export interface ForecastAttachmentInput {
  direction: Direction;
  probUp: number;
  confidence: ConfidenceTier;
  statedConfidencePct: number;
  horizon: PredictionHorizon;
  rangeLow: number;
  rangeHigh: number;
  modelId: string;
  modelLabel: string;
  source: 'ml' | 'ml-stale' | 'baseline';
}

export interface PlaceOrderParams {
  symbol: string;
  side: PaperSide;
  quantity: number;
  spotPrice: number;
  source: PaperQuoteSource;
  attachForecast?: ForecastAttachmentInput | null;
}

interface PaperContextValue {
  state: PaperAccountState;
  drawerRequest: OrderDrawerRequest | null;
  openOrderTicket: (req: OrderDrawerRequest) => void;
  closeOrderTicket: () => void;
  latestPrices: Record<string, number>;
  quoteSourceLabel: PaperQuoteSource;
  ledgerEntries: LedgerEntry[];
  refreshLedger: () => void;
  placeOrder: (
    params: PlaceOrderParams
  ) => { ok: true; order: PaperOrder } | { ok: false; errors: string[] };
  updateSettings: (
    patch: Partial<Omit<PaperSettings, 'startingBalance'>>
  ) => void;
  resetAccount: (newStartingBalance?: number) => void;
  exportJson: () => string;
  importJson: (raw: string) => { ok: true } | { ok: false; error: string };
}

const PaperContext = createContext<PaperContextValue | null>(null);

function loadInitialPaperState(): PaperAccountState {
  try {
    const raw = localStorage.getItem(PAPER_STORAGE_KEY);
    if (!raw) return createInitialPaperState(DEFAULT_STARTING_BALANCE);
    const parsed = parsePaperStateJson(raw);
    if (parsed.ok) return parsed.state;
  } catch {
    // fall through to clean default
  }
  return createInitialPaperState(DEFAULT_STARTING_BALANCE);
}

function mapRuntimeSource(source: string): PaperQuoteSource {
  if (source === 'live') return 'live';
  if (source === 'delayed') return 'delayed';
  return 'seed';
}

export const PaperProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pushToast, dataSource } = useApp();
  const [state, setState] = useState<PaperAccountState>(() => loadInitialPaperState());
  const [drawerRequest, setDrawerRequest] = useState<OrderDrawerRequest | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<LedgerEntry[]>(() => loadLocalLedger());

  // Persist versioned account state
  useEffect(() => {
    try {
      localStorage.setItem(PAPER_STORAGE_KEY, serializePaperState(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const refreshLedger = useCallback(() => {
    const current = loadLocalLedger();
    if (current.length === 0) {
      setLedgerEntries([]);
      return;
    }
    const scored = scoreLedgerEntries(current, getCandlesBySymbol);
    if (scored.newlyScoredCount > 0) {
      saveLocalLedger(scored.entries);
    }
    setLedgerEntries(scored.entries);
  }, []);

  // Re-score matured ledger entries when live quotes update
  useEffect(() => {
    refreshLedger();
  }, [refreshLedger, dataSource.asOf, dataSource.source]);

  const latestPrices = useMemo<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const s of getStockList()) {
      map[s.symbol.toUpperCase()] = s.price;
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataSource.asOf, dataSource.source]);

  const quoteSourceLabel = useMemo<PaperQuoteSource>(
    () => mapRuntimeSource(dataSource.source || getDataSourceStatus().source),
    [dataSource.source]
  );

  const openOrderTicket = useCallback((req: OrderDrawerRequest) => {
    setDrawerRequest({
      symbol: req.symbol.toUpperCase(),
      side: req.side,
      quantity: req.quantity && req.quantity > 0 ? Math.floor(req.quantity) : 1,
    });
  }, []);

  const closeOrderTicket = useCallback(() => {
    setDrawerRequest(null);
  }, []);

  const placeOrder = useCallback(
    (
      params: PlaceOrderParams
    ): { ok: true; order: PaperOrder } | { ok: false; errors: string[] } => {
      const symbol = params.symbol.trim().toUpperCase();
      let linkedForecast: LinkedForecast | null = null;
      let createdEntry: LedgerEntry | null = null;

      // Validate first before creating any ledger record
      const dryRun = executePaperOrder(state, {
        symbol,
        side: params.side,
        quantity: params.quantity,
        spotPrice: params.spotPrice,
        source: params.source,
        latestPrices: { ...latestPrices, [symbol]: params.spotPrice },
        linkedForecast: null,
      });

      if (!dryRun.ok) {
        return { ok: false, errors: dryRun.errors };
      }

      if (params.attachForecast) {
        const fc = params.attachForecast;
        const ledgerSource: 'live' | 'delayed' | 'demo' =
          params.source === 'live'
            ? 'live'
            : params.source === 'delayed'
              ? 'delayed'
              : 'demo';
        createdEntry = createLedgerEntry({
          symbol,
          horizon: fc.horizon,
          priceAtCreation: params.spotPrice,
          direction: fc.direction,
          rangeLow: fc.rangeLow,
          rangeHigh: fc.rangeHigh,
          statedConfidencePct: fc.statedConfidencePct,
          modelId: fc.modelId,
          source: ledgerSource,
        });
        linkedForecast = {
          direction: fc.direction,
          probUp: fc.probUp,
          confidence: fc.confidence,
          statedConfidencePct: createdEntry.statedConfidencePct,
          horizon: fc.horizon,
          rangeLow: createdEntry.rangeLow,
          rangeHigh: createdEntry.rangeHigh,
          modelId: createdEntry.modelId,
          modelLabel: fc.modelLabel,
          source: fc.source,
          ledgerEntryId: createdEntry.id,
          ledgerHash: createdEntry.hash,
        };
      }

      const finalResult = executePaperOrder(state, {
        symbol,
        side: params.side,
        quantity: params.quantity,
        spotPrice: params.spotPrice,
        source: params.source,
        latestPrices: { ...latestPrices, [symbol]: params.spotPrice },
        linkedForecast,
      });

      if (!finalResult.ok) {
        return { ok: false, errors: finalResult.errors };
      }

      setState(finalResult.state);

      if (createdEntry) {
        const existing = loadLocalLedger();
        const deduped = [createdEntry, ...existing.filter((e) => e.id !== createdEntry!.id)];
        saveLocalLedger(deduped);
        setLedgerEntries(deduped);
        void syncEntryToServerLedger(createdEntry, createdEntry.source);
      }

      pushToast({
        type: 'success',
        title: `Paper ${finalResult.order.side} ${finalResult.order.quantity} ${finalResult.order.symbol}`,
        description: `Filled at ${formatINR(finalResult.order.fillPrice)} (${finalResult.order.source})${
          createdEntry ? ' · Linked to ledger' : ''
        }`,
      });

      return { ok: true, order: finalResult.order };
    },
    [state, latestPrices, pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<Omit<PaperSettings, 'startingBalance'>>) => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          brokeragePct:
            patch.brokeragePct !== undefined && Number.isFinite(patch.brokeragePct)
              ? Math.max(0, Math.min(5, patch.brokeragePct))
              : prev.settings.brokeragePct,
          slippagePct:
            patch.slippagePct !== undefined && Number.isFinite(patch.slippagePct)
              ? Math.max(0, Math.min(5, patch.slippagePct))
              : prev.settings.slippagePct,
          maxPositionPct:
            patch.maxPositionPct !== undefined && Number.isFinite(patch.maxPositionPct)
              ? Math.max(1, Math.min(100, patch.maxPositionPct))
              : prev.settings.maxPositionPct,
          allowShorting:
            patch.allowShorting !== undefined
              ? patch.allowShorting
              : prev.settings.allowShorting,
        },
      }));
    },
    []
  );

  const resetAccount = useCallback(
    (newStartingBalance?: number) => {
      const target =
        newStartingBalance !== undefined &&
        Number.isFinite(newStartingBalance) &&
        newStartingBalance > 0
          ? newStartingBalance
          : state.settings.startingBalance;
      const fresh = createInitialPaperState(target);
      setState(fresh);
      pushToast({
        type: 'info',
        title: 'Paper account reset',
        description: `Virtual balance set to ${formatINR(fresh.settings.startingBalance)}.`,
      });
    },
    [state.settings.startingBalance, pushToast]
  );

  const exportJson = useCallback(() => serializePaperState(state), [state]);

  const importJson = useCallback(
    (raw: string): { ok: true } | { ok: false; error: string } => {
      const parsed = parsePaperStateJson(raw);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      setState(parsed.state);
      pushToast({
        type: 'success',
        title: 'Paper account imported',
        description: `Loaded ${parsed.state.orders.length} orders (schema v${parsed.state.schemaVersion}).`,
      });
      return { ok: true };
    },
    [pushToast]
  );

  const value = useMemo<PaperContextValue>(
    () => ({
      state,
      drawerRequest,
      openOrderTicket,
      closeOrderTicket,
      latestPrices,
      quoteSourceLabel,
      ledgerEntries,
      refreshLedger,
      placeOrder,
      updateSettings,
      resetAccount,
      exportJson,
      importJson,
    }),
    [
      state,
      drawerRequest,
      openOrderTicket,
      closeOrderTicket,
      latestPrices,
      quoteSourceLabel,
      ledgerEntries,
      refreshLedger,
      placeOrder,
      updateSettings,
      resetAccount,
      exportJson,
      importJson,
    ]
  );

  return <PaperContext.Provider value={value}>{children}</PaperContext.Provider>;
};

export function usePaper(): PaperContextValue {
  const ctx = useContext(PaperContext);
  if (!ctx) {
    throw new Error('usePaper must be used inside PaperProvider');
  }
  return ctx;
}
