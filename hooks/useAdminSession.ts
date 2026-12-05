"use client";

import { useCallback, useEffect, useState } from "react";

const TOKEN_KEY = "marketpe_admin_token";
const REFRESH_TOKEN_KEY = "marketpe_admin_refresh_token";
const API_BASE_KEY = "marketpe_admin_api_base";

function clearLegacyBrowserStorage() {
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      storage.removeItem(TOKEN_KEY);
      storage.removeItem(REFRESH_TOKEN_KEY);
      storage.removeItem(API_BASE_KEY);
    } catch {
      // Storage can be unavailable in hardened browser contexts; no credentials
      // are persisted by the current implementation in either case.
    }
  }
}

export function useAdminSession(apiBase: string) {
  const [token, setToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");

  useEffect(() => {
    // Remove historical browser-persisted tokens and editable API-host overrides.
    // Current credentials intentionally live only in memory for this browser tab.
    clearLegacyBrowserStorage();
  }, []);

  const beginSession = useCallback((nextToken: string, nextRefreshToken = "") => {
    setToken(nextToken);
    if (nextRefreshToken) setRefreshToken(nextRefreshToken);
  }, []);

  const endSession = useCallback(() => {
    clearLegacyBrowserStorage();
    setToken("");
    setRefreshToken("");
  }, []);

  const renewSession = useCallback(async () => {
    if (!refreshToken) return null;
    try {
      const response = await fetch(`${apiBase.replace(/\/$/, "")}/auth/admin/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.token) {
        endSession();
        return null;
      }
      beginSession(data.token, data.refreshToken);
      return data.token as string;
    } catch {
      return null;
    }
  }, [apiBase, beginSession, endSession, refreshToken]);

  return { mounted: true, apiBase, token, beginSession, endSession, renewSession };
}
