import type { PracticeContest, PracticeContestStatus } from "./practice-contest.api";

export type ContestListSort = "created-desc" | "created-asc" | "target-asc" | "target-desc";

export type ContestListFilters = {
  status: PracticeContestStatus | "ALL";
  search: string;
  instrument: string;
  type: string;
  createdFrom: string;
  createdTo: string;
  targetFrom: string;
  targetTo: string;
  sort: ContestListSort;
  latestOnly: boolean;
};

export function defaultContestListFilters(): ContestListFilters {
  return {
    status: "ALL", search: "", instrument: "", type: "",
    createdFrom: "", createdTo: "", targetFrom: "", targetTo: "",
    sort: "created-desc", latestOnly: false,
  };
}

const typeLabels: Record<string, string> = {
  DAY_OPEN: "Day Open Prediction",
  ONE_HOUR: "10 AM Prediction",
  MIDDAY: "Midday Prediction",
  CLOSING: "Closing Prediction",
  NEXT_DAY_CLOSE: "Next-day Closing Prediction",
  CUSTOM: "Custom schedule",
};

export function contestTypeLabel(type?: string) {
  return type ? typeLabels[type] || type.replace(/_/g, " ") : "Unspecified";
}

function timestamp(value?: string | null): number | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric",
  hour: "numeric", minute: "2-digit", hour12: true,
});

const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function formatContestDate(value?: string | null): string {
  const time = timestamp(value);
  return time === null ? "Not available" : dateTimeFormatter.format(time);
}

function dateKey(value?: string | null): string {
  const time = timestamp(value);
  if (time === null) return "";
  const parts = dateKeyFormatter.formatToParts(time);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return [part("year"), part("month"), part("day")].join("-");
}

function inDateRange(value: string | null | undefined, from: string, to: string) {
  if (!from && !to) return true;
  const key = dateKey(value);
  return Boolean(key && (!from || key >= from) && (!to || key <= to));
}

export function invalidContestDateRange(filters: ContestListFilters) {
  return Boolean(
    (filters.createdFrom && filters.createdTo && filters.createdFrom > filters.createdTo) ||
    (filters.targetFrom && filters.targetTo && filters.targetFrom > filters.targetTo)
  );
}

export function filterPracticeContestList(
  contests: PracticeContest[],
  filters: ContestListFilters,
  latestIds: readonly string[],
) {
  if (invalidContestDateRange(filters)) return [];
  const query = filters.search.trim().toLowerCase();
  const created = new Set(latestIds);
  const sortedByTarget = filters.sort.startsWith("target");
  const direction = filters.sort.endsWith("-asc") ? 1 : -1;
  return contests.filter((contest) => {
    if (filters.latestOnly && !created.has(contest.public_id)) return false;
    if (filters.status !== "ALL" && contest.status !== filters.status) return false;
    if (filters.instrument && contest.instrument_code !== filters.instrument) return false;
    if (filters.type && contest.contest_type !== filters.type) return false;
    if (!inDateRange(contest.created_at, filters.createdFrom, filters.createdTo)) return false;
    if (!inDateRange(contest.closes_at, filters.targetFrom, filters.targetTo)) return false;
    if (!query) return true;
    return [contest.title, contest.public_id, contest.question, contest.instrument_code,
      contest.instrument_name, contest.contest_type, contestTypeLabel(contest.contest_type)]
      .some((value) => String(value || "").toLowerCase().includes(query));
  }).sort((a, b) => {
    const first = timestamp(sortedByTarget ? a.closes_at : a.created_at);
    const second = timestamp(sortedByTarget ? b.closes_at : b.created_at);
    if (first === null && second !== null) return 1;
    if (second === null && first !== null) return -1;
    if (first !== null && second !== null && first !== second) return (first - second) * direction;
    return a.public_id.localeCompare(b.public_id);
  });
}
