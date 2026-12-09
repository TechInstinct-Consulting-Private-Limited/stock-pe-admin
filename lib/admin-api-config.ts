const PRODUCTION_API_BASE = "https://api.market-pe.com/api";
const DEFAULT_LOCAL_API_BASE = "http://localhost:5000/api";
type AdminImportMetaEnv = ImportMetaEnv & Readonly<{ VITE_ADMIN_API_BASE?: string }>;

const DEVELOPMENT_API_BASES = new Set([
  DEFAULT_LOCAL_API_BASE,
  "http://127.0.0.1:5000/api",
  "http://[::1]:5000/api",
  PRODUCTION_API_BASE,
]);

function normalizeApiBase(value: string) {
  return value.trim().replace(/\/$/, "");
}

/**
 * Hosted Admin builds may communicate only with the trusted production API.
 * Development can opt into a small explicit allowlist through VITE_ADMIN_API_BASE.
 */
export function getAdminApiBase() {
  if (import.meta.env.PROD) return PRODUCTION_API_BASE;

  const environment = import.meta.env as AdminImportMetaEnv;
  const configured = normalizeApiBase(environment.VITE_ADMIN_API_BASE || DEFAULT_LOCAL_API_BASE);
  if (!DEVELOPMENT_API_BASES.has(configured)) {
    throw new Error("VITE_ADMIN_API_BASE must use an approved local or production MarketPe API origin.");
  }
  return configured;
}

export function assertTrustedAdminApiBase(apiBase: string) {
  if (normalizeApiBase(apiBase) !== getAdminApiBase()) {
    throw new Error("Admin API origin is not trusted.");
  }
}

export { PRODUCTION_API_BASE };
