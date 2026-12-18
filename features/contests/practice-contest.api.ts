import type { ApiRequest } from "@/services/api-client";

export type PracticeContestStatus =
  | "DRAFT"
  | "SOON"
  | "OPEN"
  | "LIVE"
  | "CLOSED"
  | "SETTLED"
  | "CANCELLED";

export type PracticeContest = {
  public_id: string;
  title: string;
  question: string;
  status: PracticeContestStatus;
  entry_credits: string;
  prize_pool_credits: string;
  player_capacity: number;
  player_count: number;
  instrument_code?: string;
  lifecycle_mode?: "MANUAL" | "SCHEDULED";
  contest_type?: string;
  opens_at?: string | null;
  live_at?: string | null;
  closes_at?: string | null;
  settlement_source?: string | null;
  prize_distribution?: unknown;
};

export type PracticeContestDraft = {
  publicId: string;
  title: string;
  question: string;
  instrumentCode: string;
  entryCredits: string;
  prizePoolCredits: string;
  playerCapacity: string;
  lifecycleMode: "MANUAL" | "SCHEDULED";
  contestType: string;
  opensAt: string;
  liveAt: string;
  closesAt: string;
  settlementSource: string;
  status: "DRAFT" | "SOON";
  currency: "DEMO_USDT";
};

const MAX_ATOMIC = "9223372036854775807";
const AMOUNT_PATTERN = /^(0|[1-9]\d{0,12})\.\d{6}$/;

export function isExactDemoUsdtAmount(value: unknown): value is string {
  if (typeof value !== "string" || !AMOUNT_PATTERN.test(value)) return false;

  const atomic = value.replace(".", "").replace(/^0+/, "") || "0";
  return atomic.length < MAX_ATOMIC.length || (
    atomic.length === MAX_ATOMIC.length && atomic <= MAX_ATOMIC
  );
}

export function formatPracticeDemoUsdt(value: string): string {
  if (!isExactDemoUsdtAmount(value)) return "—";
  const [whole, fraction] = value.split(".");
  const grouped = new Intl.NumberFormat("en-IN").format(BigInt(whole));
  return `${grouped}.${fraction}`;
}

function assertDraftAmounts(draft: PracticeContestDraft) {
  if (draft.currency !== "DEMO_USDT") {
    throw new Error("Practice contests require Demo USDT.");
  }
  if (!isExactDemoUsdtAmount(draft.entryCredits) || draft.entryCredits === "0.000000") {
    throw new Error("Entry fee must be a positive Demo USDT amount with exactly six decimals.");
  }
  if (!isExactDemoUsdtAmount(draft.prizePoolCredits) || draft.prizePoolCredits === "0.000000") {
    throw new Error("Prize pool must be a positive Demo USDT amount with exactly six decimals.");
  }
}

const basePath = "/admin/practice/contests";

export function listPracticeContests(request: ApiRequest, status = "ALL") {
  return request<{ contests?: PracticeContest[] }>(
    `${basePath}?status=${encodeURIComponent(status)}`
  );
}

export function getPracticeContestDetails(request: ApiRequest, publicId: string) {
  return request<{ contest?: PracticeContest; entries?: unknown[]; timeline?: unknown[] }>(
    `${basePath}/${encodeURIComponent(publicId)}/details`
  );
}

export function createPracticeContest(request: ApiRequest, draft: PracticeContestDraft) {
  assertDraftAmounts(draft);
  return request<{ contest?: PracticeContest }>(basePath, {
    method: "POST",
    body: JSON.stringify(draft),
  });
}

export function updatePracticeContest(request: ApiRequest, publicId: string, draft: PracticeContestDraft) {
  assertDraftAmounts(draft);
  return request<{ contest?: PracticeContest }>(
    `${basePath}/${encodeURIComponent(publicId)}`,
    { method: "PUT", body: JSON.stringify(draft) }
  );
}

export function updatePracticeContestStatus(
  request: ApiRequest,
  publicId: string,
  status: PracticeContestStatus
) {
  return request<{ contest?: PracticeContest }>(
    `${basePath}/${encodeURIComponent(publicId)}/status`,
    { method: "PUT", body: JSON.stringify({ status }) }
  );
}

export function settlePracticeContest(
  request: ApiRequest,
  publicId: string,
  closingValue: string,
  settlementNotes: string
) {
  if (!/^\d{1,16}(?:\.\d{1,4})?$/.test(closingValue) || /^0(?:\.0+)?$/.test(closingValue)) {
    throw new Error("Verified closing value must be a positive value with up to four decimal places.");
  }
  return request<{ contest?: PracticeContest }>(
    `${basePath}/${encodeURIComponent(publicId)}/settle`,
    { method: "POST", body: JSON.stringify({ closingValue, settlementNotes }) }
  );
}
