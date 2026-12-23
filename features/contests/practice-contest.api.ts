import type { ApiRequest } from "@/services/api-client";

export type PracticeContestStatus =
  | "DRAFT"
  | "SOON"
  | "OPEN"
  | "LIVE"
  | "CLOSED"
  | "SETTLED"
  | "CANCELLED";



export type PracticeWinnerPolicy =
  | "LEGACY_CLOSEST_V1"
  | "ACCURACY_HYBRID_V2";

export type PracticePrizeTier = {
  label: string;
  startRank: number;
  endRank: number;
  percent: number;
};

export type PracticeWinnerConfiguration = {
  winnerPolicy: PracticeWinnerPolicy;
  minimumParticipants: string | null;
  maxPredictionErrorBps: string | null;
  maxPaidWinners: string | null;
  prizeDistribution?: PracticePrizeTier[];
};

export type PracticeWinnerPayload = {
  winnerPolicy: PracticeWinnerPolicy;
  minimumParticipants: number | null;
  maxPredictionErrorBps: number | null;
  maxPaidWinners: number | null;
  prizeDistribution?: PracticePrizeTier[];
};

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
  instrument_name?: string;
  created_at?: string | null;
  lifecycle_mode?: "MANUAL" | "SCHEDULED";
  contest_type?: string;
  opens_at?: string | null;
  live_at?: string | null;
  closes_at?: string | null;
  settlement_source?: string | null;
  settlement_value?: string | null;
  settled_at?: string | null;
  settlement_notes?: string | null;
  prize_distribution?: PracticePrizeTier[] | null;

  winner_policy?: PracticeWinnerPolicy;
  minimum_participants?: number | null;
  max_prediction_error_bps?: number | null;
  max_paid_winners?: number | null;

  eligible_player_count?: number | null;
  paid_winner_count?: number | null;

  distributed_prize_atomic?: string | null;
  unallocated_prize_atomic?: string | null;

  distributed_prize_credits?: string | null;
  unallocated_prize_credits?: string | null;

  settlement_outcome?: string | null;
  cancelled_at?: string | null;
  cancelled_reason?: string | null;
};


export type PracticeContestEntry = {
  id: string | number;
  mobile: string;
  status: string;
  entry_credits: string;
  prediction_value: string | number | null;
  reward_credits: string;
  settlement_rank: number | null;
  prediction_error?: string | null;
  winner_eligible?: boolean | null;
  joined_at: string;
};

export type PracticeContestDetails = {
  contest?: PracticeContest;
  entries?: PracticeContestEntry[];
  timeline?: unknown[];
};

export type PracticeContestDraft =
  PracticeWinnerConfiguration & {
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

export type PracticeContestSaveInput =
  Omit<
    PracticeContestDraft,
    keyof PracticeWinnerConfiguration
  > & PracticeWinnerPayload;

export type PracticeScheduleWindow =
  | {
      tradingDays: number;
      endDate?: never;
      allowStartedEntries?: false;
    }
  | {
      tradingDays?: never;
      endDate: string;
      allowStartedEntries?: boolean;
    };

export type PracticeBulkScheduleInput =
  Partial<PracticeWinnerPayload> &
  PracticeScheduleWindow & {
    instrumentCode: string;
    startDate: string;

    contestType?:
      | "DAY_OPEN"
      | "ONE_HOUR"
      | "MIDDAY"
      | "CLOSING"
      | "NEXT_DAY_CLOSE";

    opensTime: string;
    liveTime: string;
    closesTime: string;
    entryCredits: string;
    prizePoolCredits: string;
    playerCapacity: number;
    excludedDates: string[];
    settlementSource: string;
  };





export type PracticeSchedulePreviewInput =
  PracticeScheduleWindow &
  Pick<
    PracticeBulkScheduleInput,
    | "startDate"
    | "contestType"
    | "opensTime"
    | "liveTime"
    | "closesTime"
    | "excludedDates"
  >;

export type PracticeSchedulePreview = {
  items: Array<{
    date: string;
    opensAt: string;
    liveAt: string;
    closesAt: string;
    contestType: string | null;
  }>;
  skipped: Array<{
    date: string;
    reason: string;
  }>;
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

export function normalizePracticeDemoUsdtAmount(value: unknown): string {
  if (typeof value !== "string" || !/^(0|[1-9]\d*)(?:\.\d{1,6})?$/.test(value)) {
    throw new Error("Amount must be a positive Demo USDT value with up to six decimal places.");
  }

  const [whole, fraction = ""] = value.split(".");
  const normalized = `${whole}.${fraction.padEnd(6, "0")}`;
  if (!isExactDemoUsdtAmount(normalized) || normalized === "0.000000") {
    throw new Error("Amount must be a positive Demo USDT value within the supported limit.");
  }
  return normalized;
}

export function formatPracticeDemoUsdt(value: string): string {
  if (!isExactDemoUsdtAmount(value)) return "—";
  const [whole, fraction] = value.split(".");
  const grouped = new Intl.NumberFormat("en-IN").format(BigInt(whole));
  return `${grouped}.${fraction}`;
}

function assertDraftAmounts(draft: PracticeContestSaveInput) {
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

export function getPracticeContestDetails(
  request: ApiRequest,
  publicId: string
) {
  return request<PracticeContestDetails>(
    `${basePath}/${encodeURIComponent(publicId)}/details`
  );
}

export function createPracticeContest(
  request: ApiRequest,
  draft: PracticeContestSaveInput
) {
  assertDraftAmounts(draft);

  return request<{ contest?: PracticeContest }>(
    basePath,
    {
      method: "POST",
      body: JSON.stringify(draft),
    }
  );
}

export function createPracticeBulkScheduledContests(request: ApiRequest, input: PracticeBulkScheduleInput) {
  const payload = {
    ...input,
    entryCredits: normalizePracticeDemoUsdtAmount(input.entryCredits),
    prizePoolCredits: normalizePracticeDemoUsdtAmount(input.prizePoolCredits),
  };
  return request<{ schedule: { created: Array<{ publicId: string; date: string }>; skipped: Array<{ date: string; reason: string }> } }>(
    `${basePath}/bulk-schedule`,
    { method: "POST", body: JSON.stringify(payload) }
  );
}

export function previewPracticeBulkSchedule(
  request: ApiRequest,
  input: PracticeSchedulePreviewInput
) {
  return request<{ schedule: PracticeSchedulePreview }>(
    `${basePath}/bulk-schedule/preview`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}

export function updatePracticeContest(
  request: ApiRequest,
  publicId: string,
  draft: PracticeContestSaveInput
) {
  assertDraftAmounts(draft);

  return request<{ contest?: PracticeContest }>(
    `${basePath}/${encodeURIComponent(publicId)}`,
    {
      method: "PUT",
      body: JSON.stringify(draft),
    }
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

export type PracticeSettlementInput = {
  closingValue: string;
  settlementNotes: string;
  settlementSource: string;
  sourceReference: string;
  marketValueVerified: boolean;
};

export function settlePracticeContest(
  request: ApiRequest,
  publicId: string,
  input: PracticeSettlementInput
) {
  const payload = {
    ...input,
    closingValue: input.closingValue.trim(),
    settlementNotes: input.settlementNotes.trim(),
    sourceReference: input.sourceReference.trim(),
  };

  if (
    !/^\d{1,16}(?:\.\d{1,4})?$/.test(payload.closingValue) ||
    Number(payload.closingValue) <= 0
  ) {
    throw new Error(
      "Verified closing value must be positive with up to four decimal places."
    );
  }

  if (
    payload.settlementNotes.length < 10 ||
    payload.settlementNotes.length > 1000
  ) {
    throw new Error("Enter a valid manual settlement reason.");
  }

  if (
    !["NSE", "BSE", "DHAN", "OTHER"].includes(
      payload.settlementSource
    )
  ) {
    throw new Error("Select a valid market data source.");
  }

  if (
    !payload.sourceReference ||
    payload.sourceReference.length > 500
  ) {
    throw new Error("Enter a valid market source reference.");
  }

  if (payload.marketValueVerified !== true) {
    throw new Error("Confirm market value verification.");
  }

  return request<{ contest?: PracticeContest }>(
    `${basePath}/${encodeURIComponent(publicId)}/settle`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
}
