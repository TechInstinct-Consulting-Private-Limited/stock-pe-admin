"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const LEGACY_KEYS = ["marketpe_admin_token", "marketpe_admin_refresh_token", "marketpe_admin_api_base"];
const CSRF_KEY = "marketpe_admin_csrf";
type AdminSessionResponse = { csrfToken?: string; refreshRequired?: boolean };
function clearLegacy() { for (const storage of [window.localStorage, window.sessionStorage]) { try { LEGACY_KEYS.forEach((key) => storage.removeItem(key)); } catch {} } }
function readCsrf() { try { return window.sessionStorage.getItem(CSRF_KEY) || ""; } catch { return ""; } }
function saveCsrf(value: string) { try { window.sessionStorage.setItem(CSRF_KEY, value); } catch {} }
function clearCsrf() { try { window.sessionStorage.removeItem(CSRF_KEY); } catch {} }

export function useAdminSession(apiBase: string) {
  const [authenticated, setAuthenticated] = useState(false);
  const [csrfToken, setCsrfToken] = useState("");
  const [mounted, setMounted] = useState(false);
  const refreshFlight = useRef<Promise<boolean> | null>(null);
  const restored = useRef(false);
  const accept = useCallback((data: { csrfToken?: string }) => { if (!data.csrfToken) throw new Error("Missing Admin CSRF protection"); saveCsrf(data.csrfToken); setCsrfToken(data.csrfToken); setAuthenticated(true); }, []);
  const reset = useCallback(() => { clearLegacy(); clearCsrf(); setCsrfToken(""); setAuthenticated(false); }, []);
  const refreshSession = useCallback(async () => {
    if (refreshFlight.current) return refreshFlight.current;
    const task = (async () => {
      const csrf = csrfToken || readCsrf(); if (!csrf) return false;
      try {
        const response = await fetch(`${apiBase.replace(/\/$/, "")}/auth/admin/refresh`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-MarketPe-CSRF": csrf }, body: "{}" });
        const data = await response.json().catch((): AdminSessionResponse => ({})) as AdminSessionResponse; if (!response.ok || !data.csrfToken) return false;
        accept(data); return true;
      } finally { refreshFlight.current = null; }
    })();
    refreshFlight.current = task; return task;
  }, [accept, apiBase, csrfToken]);
  const endSession = useCallback(async () => {
    try { await fetch(`${apiBase.replace(/\/$/, "")}/auth/admin/logout`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", ...(csrfToken || readCsrf() ? { "X-MarketPe-CSRF": csrfToken || readCsrf() } : {}) }, body: "{}" }); } finally { reset(); }
  }, [apiBase, csrfToken, reset]);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    clearLegacy();
    void (async () => { try {
      const response = await fetch(`${apiBase.replace(/\/$/, "")}/auth/admin/session`, { credentials: "include" });
      const data = await response.json().catch((): AdminSessionResponse => ({})) as AdminSessionResponse;
      if (response.ok && data.csrfToken) { accept(data); if (data.refreshRequired) await refreshSession(); }
    } finally { setMounted(true); } })();
  }, [accept, apiBase, refreshSession]);
  return { mounted, apiBase, authenticated, csrfToken, beginSession: accept, endSession, refreshSession };
}
