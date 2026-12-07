import { assertTrustedAdminApiBase } from "@/lib/admin-api-config";

export type ApiData = Record<string, unknown> & { message?: string };
export type ApiRequest = <T extends ApiData = ApiData>(path: string, options?: RequestInit) => Promise<T>;

export function createApiClient(apiBase: string, csrfToken = "", refreshSession?: () => Promise<boolean>) {
  assertTrustedAdminApiBase(apiBase);
  const request: ApiRequest = async <T extends ApiData = ApiData>(path: string, options: RequestInit = {}): Promise<T> => {
    const send = async () => {
      const stateChanging = !["GET", "HEAD", "OPTIONS"].includes((options.method || "GET").toUpperCase());
      const response = await fetch(`${apiBase.replace(/\/$/, "")}${path}`, {
        ...options,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          ...(stateChanging && csrfToken ? { "X-MarketPe-CSRF": csrfToken } : {}),
          ...options.headers,
        },
      });
      const rawData: unknown = await response.json().catch(() => ({}));
      const data = (rawData && typeof rawData === "object" ? rawData : {}) as ApiData;
      return { response, data };
    };

    let { response, data } = await send();
    if (response.status === 401 && refreshSession) {
      if (await refreshSession()) ({ response, data } = await send());
    }
    if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "Request failed");
    return data as T;
  };

  return { request };
}
