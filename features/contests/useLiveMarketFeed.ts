"use client";

import { useSyncExternalStore } from "react";

const SYMBOLS: Record<string, string> = {
  NIFTY50: "^NSEI",
  SENSEX: "^BSESN",
  BANKNIFTY: "^NSEBANK",
  NIFTYMIDCAP100: "NIFTY_MIDCAP_100.NS",
};
const SUPPORTED = new Set(Object.values(SYMBOLS));
const PROVIDERS = new Set(["yahoo-chart", "dhan-live", "dhan"]);
const TYPES = new Set(["market_snapshot", "market_tick", "market_display_snapshot", "market_display_tick"]);
const MAX_AGE_MS = 60_000;
const FLASH_MS = 1_500;

type Point = { at: number; value: number };
type Quote = {
  value: number;
  changePercent: number | null;
  provider: string;
  marketState: string;
  observedAt: number;
  changedAt: number;
  direction: "up" | "down" | null;
  history: Point[];
};
type Snapshot = { quotes: Record<string, Quote>; connected: boolean; now: number };
const EMPTY: Snapshot = { quotes: {}, connected: false, now: 0 };
const emptySubscribe = () => () => {};
const emptySnapshot = () => EMPTY;

function createStore(url: string) {
  let snapshot = EMPTY;
  let socket: WebSocket | null = null;
  let reconnect: ReturnType<typeof setTimeout> | null = null;
  let clock: ReturnType<typeof setInterval> | null = null;
  let attempts = 0;
  const listeners = new Set<() => void>();
  const emit = (next: Snapshot) => {
    snapshot = next;
    listeners.forEach((listener) => listener());
  };

  function accept(data: unknown) {
    if (typeof data !== "string") return;
    let message: { type?: string; data?: unknown };
    try { message = JSON.parse(data); } catch { return; }
    if (!message || !TYPES.has(message.type ?? "") || !Array.isArray(message.data)) return;
    const quotes = { ...snapshot.quotes };
    const now = Date.now();
    let changed = false;

    for (const raw of message.data.slice(0, 100)) {
      if (!raw || typeof raw !== "object" || !SUPPORTED.has(raw.rawSymbol)
        || !PROVIDERS.has(raw.provider) || !Number.isFinite(raw.rawValue) || raw.rawValue <= 0) continue;
      const at = Date.parse(raw.exchangeUpdatedAt ?? raw.quoteUpdatedAt ?? "");
      if (!Number.isFinite(at) || at <= 0 || at > now + 5_000) continue;
      const previous = quotes[raw.rawSymbol];
      if (previous && at < previous.observedAt) continue;
      if (previous && at === previous.observedAt &&
          (message.type?.endsWith("snapshot") || (previous.provider === "dhan-live" && raw.provider !== "dhan-live"))) continue;
      const percent = typeof raw.percentChange === "number" && Number.isFinite(raw.percentChange) ? raw.percentChange : null;
      if (previous && at === previous.observedAt && previous.value === raw.rawValue && previous.changePercent === percent) continue;

      const direction = previous && previous.value !== raw.rawValue
        ? (raw.rawValue > previous.value ? "up" : "down") : null;
      let history = previous && at - previous.observedAt <= 5 * 60_000 ? previous.history.slice() : [];
      if (history.length && history[history.length - 1].at === at) history.pop();
      history = [...history, { at, value: raw.rawValue }].slice(-120);
      quotes[raw.rawSymbol] = {
        value: raw.rawValue, changePercent: percent, provider: raw.provider,
        marketState: typeof raw.marketState === "string" ? raw.marketState : "UNKNOWN",
        observedAt: at, direction, changedAt: direction ? now : 0, history,
      };
      changed = true;
    }
    if (changed) emit({ quotes, connected: snapshot.connected, now });
  }

  function retry() {
    if (!listeners.size || reconnect) return;
    reconnect = setTimeout(() => {
      reconnect = null;
      connect();
    }, Math.min(30_000, 1_000 * 2 ** Math.min(attempts++, 5)));
  }

  function connect() {
    if (!listeners.size || socket) return;
    let current: WebSocket;
    try { current = new WebSocket(url); } catch { retry(); return; }
    socket = current;
    current.onopen = () => {
      if (socket !== current) return;
      attempts = 0;
      emit({ ...snapshot, connected: true, now: Date.now() });
    };
    current.onmessage = (event) => { if (socket === current) accept(event.data); };
    current.onerror = () => current.close();
    current.onclose = () => {
      if (socket !== current) return;
      socket = null;
      emit({ ...snapshot, connected: false, now: Date.now() });
      retry();
    };
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) {
        clock = setInterval(() => emit({ ...snapshot, now: Date.now() }), 1_000);
        connect();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size) return;
        if (reconnect) clearTimeout(reconnect);
        if (clock) clearInterval(clock);
        reconnect = null;
        clock = null;
        const current = socket;
        socket = null;
        if (current) current.close();
        attempts = 0;
        snapshot = EMPTY;
      };
    },
  };
}

const stores = new Map<string, ReturnType<typeof createStore>>();
export function useMarketFeed(url: string | null) {
  if (url && !stores.has(url)) stores.set(url, createStore(url));
  const store = url ? stores.get(url) : undefined;
  return useSyncExternalStore(store?.subscribe ?? emptySubscribe, store?.getSnapshot ?? emptySnapshot, emptySnapshot);
}

export function marketSocketUrl(apiBase: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const url = new URL(apiBase.replace(/\/+$/, "") + "/market/live", window.location.origin);
    if (url.protocol === "http:") url.protocol = "ws:";
    if (url.protocol === "https:") url.protocol = "wss:";
    if (!["ws:", "wss:"].includes(url.protocol) || (window.location.protocol === "https:" && url.protocol !== "wss:")) return null;
    return url.toString();
  } catch { return null; }
}

export function selectMarketQuote(feed: Snapshot, code: string, baselineAt?: string | null) {
  const key = code.trim().toUpperCase();
  const rawSymbol = SYMBOLS[key] ?? key;
  const candidate = feed.quotes[rawSymbol];
  const baseline = Date.parse(baselineAt ?? "");
  const quote = candidate && (!Number.isFinite(baseline) || candidate.observedAt >= baseline) ? candidate : null;
  const delayed = !!quote && feed.now - quote.observedAt > MAX_AGE_MS;
  const recent = !!quote && feed.connected && !delayed;
  const direction = recent && quote && feed.now - quote.changedAt < FLASH_MS ? quote.direction : null;
  const label = quote
    ? !feed.connected ? "Last market snapshot"
      : delayed ? "Delayed market quote"
      : quote.marketState === "CLOSED" ? "Market closed"
      : quote.provider === "dhan-live" ? "Live market update" : "Market update"
    : "Last market snapshot";
  return { quote, delayed, recent, direction, label };
}

export function marketTime(at: number) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(at);
}

export function priceDirectionClass(direction: "up" | "down" | null, dark = false) {
  return direction === "up" ? (dark ? "text-emerald-300" : "text-emerald-700")
    : direction === "down" ? (dark ? "text-rose-300" : "text-rose-600") : (dark ? "text-white" : "text-[#081C2C]");
}
