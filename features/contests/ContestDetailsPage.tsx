"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getContestDetails } from "./contest.api";
import type { ApiRequest } from "@/services/api-client";
import { formatAmount, formatMarketValue } from "@/lib/formatters";
import type { Contest, WinnerEntry } from "./contest.types";
import type { PrizeDistributionTier } from "@/types/admin";

const formatDate = (value?: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" }) : "Not available";

type ContestDetail = Contest & {
  created_at?: string | null; settled_at?: string | null; instrument_name?: string;
  instrument_code?: string; market_value?: string | number | null; market_observed_at?: string | null;
  market_provider?: string | null; settlement_value?: string | number | null;
  settlement_source?: string | null; settlement_notes?: string | null;
};
type ContestEntry = WinnerEntry & { is_demo_usdt?: boolean; demo_usdt_reward?: string | number | null };
type TimelineEvent = { occurred_at?: string | null; previous_status?: string; next_status?: string; trigger_source?: string };
type ContestDetailsResponse = { contest?: ContestDetail; entries?: ContestEntry[]; timeline?: TimelineEvent[] };

export function ContestDetailsPage({ publicId, request, onBack }: { publicId: string; request: ApiRequest; onBack: () => void }) {
  const [data, setData] = useState<ContestDetailsResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => { setLoading(true); try { setData(await getContestDetails(request, publicId) as ContestDetailsResponse); setError(""); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load contest details"); } finally { setLoading(false); } }, [publicId, request]);
  useEffect(() => {
    let active = true;
    getContestDetails(request, publicId)
      .then((response) => { if (active) { setData(response as ContestDetailsResponse); setError(""); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Could not load contest details"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [publicId, request]);
  useEffect(() => { const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 15_000); return () => window.clearInterval(timer); }, [load]);

  const contest = data?.contest;
  const isDemoUsdt = Boolean(contest?.is_demo_usdt);
  const prizeDistribution: PrizeDistributionTier[] = Array.isArray(contest?.prize_distribution) && contest.prize_distribution.length ? contest.prize_distribution : DEFAULT_PRIZE_DISTRIBUTION;
  return <main className="min-h-screen bg-[#f3f7f5] p-5 text-slate-950 md:p-10"><div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-center justify-between gap-3"><Button variant="outline" onClick={onBack}><ArrowLeft size={16} /> Back to contest operations</Button><Button variant="outline" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button></div>{error ? <div className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-5 text-rose-800">{error}</div> : !contest ? <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-slate-500">Loading contest details…</div> : <><header className="mt-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><p className="text-xs font-black uppercase tracking-[.16em] text-emerald-700">Contest details · {contest.lifecycle_mode}</p><h1 className="mt-2 text-3xl font-black">{contest.title}</h1><p className="mt-2 text-slate-600">{contest.question}</p><div className="mt-5 flex flex-wrap gap-3 text-sm font-bold"><span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">{contest.status}</span><span className="rounded-full bg-slate-100 px-3 py-1">{contest.player_count} / {contest.player_capacity} players</span><span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">{formatAmount(contest.prize_pool_credits)} {isDemoUsdt ? "Demo USDT pool" : "demo credits"}</span></div></header><section className="mt-6 grid gap-5 lg:grid-cols-2"><Panel title="Schedule (IST)"><Row label="Created" value={formatDate(contest.created_at)} /><Row label="Entry opens" value={formatDate(contest.opens_at)} /><Row label="Prediction closes / Live at" value={formatDate(contest.live_at)} /><Row label="Contest closes" value={formatDate(contest.closes_at)} /><Row label="Settled" value={formatDate(contest.settled_at)} /></Panel><Panel title="Market and settlement"><Row label="Instrument" value={`${contest.instrument_name} (${contest.instrument_code})`} /><Row label="Latest market value" value={formatMarketValue(contest.market_value)} /><Row label="Snapshot captured" value={formatDate(contest.market_observed_at)} /><Row label="Market provider" value={contest.market_provider || "Not available"} /><Row label="Settlement value" value={contest.settlement_value === null || contest.settlement_value === undefined ? "Not settled" : formatMarketValue(contest.settlement_value)} /><Row label="Source" value={contest.settlement_source || "Not available"} /></Panel></section><section className="mt-6 grid gap-5 lg:grid-cols-2"><Panel title="Prize distribution"><p className="mb-3 text-sm text-slate-500">Applied automatically on settlement. Equal predictions share the rank slots they occupy.</p><div className="space-y-2">{prizeDistribution.map((tier) => <div key={`${tier.startRank}-${tier.endRank}`} className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-sm"><span className="font-bold">{tier.label}</span><span className="text-slate-600">Ranks {tier.startRank}{tier.endRank !== tier.startRank ? `–${tier.endRank}` : ""} · {tier.percent}%</span></div>)}</div></Panel><Panel title={isDemoUsdt ? "Automatic Demo USDT rewards" : "Participants and results"}><p className="mb-3 text-sm text-slate-500">{isDemoUsdt ? "Prize-pool rewards are credited automatically after settlement. This is an internal demo balance, not a blockchain transfer." : "Masked user data only. Results appear after settlement."}</p><div className="space-y-2">{(data.entries || []).map((entry) => <div key={entry.id} className="flex justify-between rounded-lg border border-slate-100 p-3 text-sm"><span>{entry.mobile} · {entry.status}</span><span className="font-bold">{entry.is_demo_usdt ? entry.status === "WON" ? `${formatAmount(entry.demo_usdt_reward || 0)} Demo USDT · Credited` : "No reward" : `${formatAmount(entry.reward_credits || 0)} credits`}</span></div>)}{!data.entries?.length && <p className="text-sm text-slate-500">No participants yet.</p>}</div></Panel></section><section className="mt-6 grid gap-5 lg:grid-cols-2"><Panel title="Lifecycle timeline"><div className="space-y-3"><Timeline title="Contest created" value={formatDate(contest.created_at)} />{(data.timeline || []).map((event, index) => <Timeline key={`${event.occurred_at}-${index}`} title={`${event.previous_status} → ${event.next_status} (${event.trigger_source})`} value={formatDate(event.occurred_at)} />)}{!data.timeline?.length && <p className="text-sm text-slate-500">No lifecycle changes recorded yet.</p>}</div></Panel></section>{contest.settlement_notes && <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-black">Settlement note</h2><p className="mt-2 text-sm text-slate-600">{contest.settlement_notes}</p></section>}</>}</div></main>;
}

const DEFAULT_PRIZE_DISTRIBUTION = [
  { label: "1st Place", startRank: 1, endRank: 1, percent: 40 },
  { label: "2nd Place", startRank: 2, endRank: 2, percent: 20 },
  { label: "3rd Place", startRank: 3, endRank: 3, percent: 15 },
  { label: "Rank 4–5", startRank: 4, endRank: 5, percent: 10 },
  { label: "Rank 6–10", startRank: 6, endRank: 10, percent: 8 },
  { label: "Rank 11–50", startRank: 11, endRank: 50, percent: 5 },
  { label: "Rank 51–100", startRank: 51, endRank: 100, percent: 2 },
];

function Panel({ title, children }: { title: string; children: React.ReactNode }) { return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-black">{title}</h2><div className="mt-4 space-y-3">{children}</div></section>; }
function Row({ label, value }: { label: string; value: string }) { return <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 text-sm last:border-0"><span className="font-bold text-slate-500">{label}</span><span>{value}</span></div>; }
function Timeline({ title, value }: { title: string; value: string }) { return <div className="border-l-2 border-emerald-500 pl-3"><p className="font-bold">{title}</p><p className="text-xs text-slate-500">{value}</p></div>; }
