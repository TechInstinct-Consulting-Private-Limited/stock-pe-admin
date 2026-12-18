"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CircleAlert, Pencil, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ApiRequest } from "@/services/api-client";
import {
  createPracticeContest,
  formatPracticeDemoUsdt,
  getPracticeContestDetails,
  PracticeContest,
  PracticeContestDraft,
  PracticeContestStatus,
  updatePracticeContest,
  updatePracticeContestStatus,
  listPracticeContests,
  settlePracticeContest,
} from "./practice-contest.api";

const statuses: PracticeContestStatus[] = ["DRAFT", "SOON", "OPEN", "LIVE", "CLOSED", "SETTLED", "CANCELLED"];
const nextStatus: Partial<Record<PracticeContestStatus, PracticeContestStatus>> = {
  DRAFT: "SOON", SOON: "OPEN", OPEN: "LIVE", LIVE: "CLOSED",
};

const blankDraft = (): PracticeContestDraft => ({
  publicId: "", title: "", question: "", instrumentCode: "NIFTY50",
  entryCredits: "50.000000", prizePoolCredits: "1000.000000", playerCapacity: "100",
  lifecycleMode: "MANUAL", contestType: "CUSTOM", opensAt: "", liveAt: "", closesAt: "",
  settlementSource: "Verified market reference", status: "DRAFT", currency: "DEMO_USDT",
});

function toLocalInput(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function asDraft(contest: PracticeContest): PracticeContestDraft {
  return {
    publicId: contest.public_id, title: contest.title, question: contest.question,
    instrumentCode: contest.instrument_code || "", entryCredits: contest.entry_credits, prizePoolCredits: contest.prize_pool_credits,
    playerCapacity: String(contest.player_capacity), lifecycleMode: contest.lifecycle_mode || "MANUAL",
    contestType: contest.contest_type || "CUSTOM", opensAt: toLocalInput(contest.opens_at),
    liveAt: toLocalInput(contest.live_at), closesAt: toLocalInput(contest.closes_at),
    settlementSource: contest.settlement_source || "Verified market reference",
    status: contest.status === "SOON" ? "SOON" : "DRAFT", currency: "DEMO_USDT",
  };
}

function toUtc(value: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : value;
}

function isModeDisabled(message: string) {
  return /mode.*unavailable|feature.*unavailable/i.test(message);
}

function isAuthorizationError(message: string) {
  return /administrator access|required|unauthorized|request failed/i.test(message);
}

export function PracticeContestManagement({ request, onBack }: { request: ApiRequest; onBack: () => void }) {
  const [filter, setFilter] = useState("ALL");
  const [contests, setContests] = useState<PracticeContest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"create" | "edit" | "details" | "settle" | null>(null);
  const [selected, setSelected] = useState<PracticeContest | null>(null);
  const [detail, setDetail] = useState<{ contest?: PracticeContest; timeline?: unknown[]; entries?: unknown[] } | null>(null);
  const [form, setForm] = useState<PracticeContestDraft>(blankDraft);
  const [submitting, setSubmitting] = useState(false);
  const [settlement, setSettlement] = useState({ closingValue: "", settlementNotes: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listPracticeContests(request, filter);
      setContests(data.contests || []);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load Practice contests.");
    } finally {
      setLoading(false);
    }
  }, [filter, request]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const totals = useMemo(() => ({
    open: contests.filter((contest) => contest.status === "OPEN").length,
    live: contests.filter((contest) => contest.status === "LIVE").length,
  }), [contests]);

  const openCreate = () => { setSelected(null); setForm(blankDraft()); setDialog("create"); };
  const openEdit = (contest: PracticeContest) => { setSelected(contest); setForm(asDraft(contest)); setDialog("edit"); };
  const openDetails = async (contest: PracticeContest) => {
    setSelected(contest); setDetail(null); setDialog("details");
    try { setDetail(await getPracticeContestDetails(request, contest.public_id)); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Unable to load Practice contest details."); }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const payload = { ...form, opensAt: toUtc(form.opensAt), liveAt: toUtc(form.liveAt), closesAt: toUtc(form.closesAt) };
      if (dialog === "create") await createPracticeContest(request, payload);
      else if (selected) await updatePracticeContest(request, selected.public_id, payload);
      setDialog(null); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Practice contest could not be saved."); }
    finally { setSubmitting(false); }
  };

  const advance = async (contest: PracticeContest) => {
    const status = nextStatus[contest.status];
    if (!status) return;
    try { await updatePracticeContestStatus(request, contest.public_id, status); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "Practice contest status could not be updated."); }
  };

  const settle = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    try {
      await settlePracticeContest(request, selected.public_id, settlement.closingValue, settlement.settlementNotes);
      setDialog(null);
      setSettlement({ closingValue: "", settlementNotes: "" });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Practice contest could not be settled.");
    } finally {
      setSubmitting(false);
    }
  };

  return <main className="min-h-screen bg-[#f3f7f5] p-5 text-slate-950 md:p-8"><section className="mx-auto max-w-7xl">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-6"><div><button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm font-bold text-emerald-700 hover:underline"><ArrowLeft size={16} /> Legacy contest operations</button><p className="mt-4 text-xs font-black uppercase tracking-[.16em] text-emerald-700">Practice domain</p><h1 className="mt-2 text-3xl font-black">Practice Contest Management</h1><p className="mt-2 text-sm text-slate-600">Demo USDT only. Real contests, settlement, payouts, and bulk scheduling are unavailable here.</p></div><div className="flex gap-2"><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button><Button onClick={openCreate}><Plus size={16} /> Create Practice Contest</Button></div></div>
    <div className="mt-5 grid gap-3 sm:grid-cols-2"><Metric label="Open Practice contests" value={totals.open} /><Metric label="Live Practice contests" value={totals.live} /></div>
    {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><div className="flex gap-2"><CircleAlert className="shrink-0" size={18} /><div><p className="font-bold">{isModeDisabled(error) ? "Practice contests are currently disabled." : isAuthorizationError(error) ? "Your Admin session is not authorized for this request." : "Practice contest request failed."}</p><p className="mt-1">{error}</p></div></div></div>}
    <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap gap-2 border-b border-slate-100 p-4"><button type="button" onClick={() => setFilter("ALL")} className={`rounded-full px-3 py-1.5 text-xs font-bold ${filter === "ALL" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>All</button>{statuses.map((status) => <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${filter === status ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>{status}</button>)}</div><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Contest</TableHead><TableHead>Status</TableHead><TableHead>Schedule</TableHead><TableHead>Participation</TableHead><TableHead>Demo USDT</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{contests.map((contest) => { const editable = ["DRAFT", "SOON"].includes(contest.status) && contest.player_count === 0; const next = nextStatus[contest.status]; return <TableRow key={contest.public_id}><TableCell className="min-w-[220px]"><p className="font-bold">{contest.title}</p><p className="mt-1 max-w-[280px] truncate text-xs text-slate-500">{contest.question}</p></TableCell><TableCell><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{contest.status}</span></TableCell><TableCell className="min-w-[170px] text-xs text-slate-600">{contest.opens_at ? new Date(contest.opens_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Not scheduled"}</TableCell><TableCell>{contest.player_count} / {contest.player_capacity}</TableCell><TableCell className="min-w-[160px]"><p className="font-bold">{formatPracticeDemoUsdt(contest.prize_pool_credits)} Demo USDT</p><p className="text-xs text-slate-500">Entry {formatPracticeDemoUsdt(contest.entry_credits)} Demo USDT</p></TableCell><TableCell className="min-w-[260px] text-right"><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => void openDetails(contest)}>Details</Button><Button size="sm" variant="outline" disabled={!editable} title={editable ? "Edit contest" : "Only empty DRAFT or SOON contests can be edited"} onClick={() => openEdit(contest)}><Pencil size={14} /> Edit</Button>{next && <Button size="sm" variant="outline" onClick={() => void advance(contest)}>{next}</Button>}{contest.status === "CLOSED" && <Button size="sm" onClick={() => { setSelected(contest); setSettlement({ closingValue: "", settlementNotes: "" }); setDialog("settle"); }}>Settle</Button>}</div></TableCell></TableRow>; })}{!loading && contests.length === 0 && <TableRow><TableCell colSpan={6} className="py-12 text-center text-slate-500">No Practice contests match this filter.</TableCell></TableRow>}{loading && <TableRow><TableCell colSpan={6} className="py-12 text-center text-slate-500">Loading Practice contests…</TableCell></TableRow>}</TableBody></Table></div></section>
    <ContestFormDialog open={dialog === "create" || dialog === "edit"} editing={dialog === "edit"} form={form} setForm={setForm} submitting={submitting} onSubmit={save} onOpenChange={(open) => !open && setDialog(null)} />
    <Dialog open={dialog === "details"} onOpenChange={(open) => !open && setDialog(null)}><DialogContent><DialogHeader><DialogTitle>{detail?.contest?.title || selected?.title || "Practice contest details"}</DialogTitle><DialogDescription>Read-only Practice domain information.</DialogDescription></DialogHeader>{detail?.contest ? <div className="space-y-3 text-sm"><p>{detail.contest.question}</p><p><b>Prize pool:</b> {formatPracticeDemoUsdt(detail.contest.prize_pool_credits)} Demo USDT</p><p><b>Entry fee:</b> {formatPracticeDemoUsdt(detail.contest.entry_credits)} Demo USDT</p><p><b>Participants:</b> {detail.contest.player_count} / {detail.contest.player_capacity}</p><p><b>Lifecycle events:</b> {detail.timeline?.length || 0}</p></div> : <p className="text-sm text-slate-500">Loading verified contest details…</p>}</DialogContent></Dialog>
    <Dialog open={dialog === "settle"} onOpenChange={(open) => !open && setDialog(null)}><DialogContent><DialogHeader><DialogTitle>Settle Practice contest</DialogTitle><DialogDescription>Enter the verified closing value. This finalizes every active entry, calculates Demo USDT rewards, and cannot be undone.</DialogDescription></DialogHeader><form onSubmit={settle} className="space-y-4"><label className="block text-sm font-bold text-slate-700">Verified closing value<Input className="mt-1.5" inputMode="decimal" value={settlement.closingValue} onChange={(event) => setSettlement({ ...settlement, closingValue: event.target.value })} placeholder="25000.0000" required /></label><label className="block text-sm font-bold text-slate-700">Settlement note<Input className="mt-1.5" value={settlement.settlementNotes} onChange={(event) => setSettlement({ ...settlement, settlementNotes: event.target.value })} placeholder="Verified market reference" /></label><DialogFooter><Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button type="submit" disabled={submitting}>{submitting ? "Settling…" : "Settle contest"}</Button></DialogFooter></form></DialogContent></Dialog>
  </section></main>;
}

function ContestFormDialog({ open, editing, form, setForm, submitting, onSubmit, onOpenChange }: { open: boolean; editing: boolean; form: PracticeContestDraft; setForm: (value: PracticeContestDraft) => void; submitting: boolean; onSubmit: (event: FormEvent) => void; onOpenChange: (open: boolean) => void }) {
  const field = (key: keyof PracticeContestDraft, label: string, type = "text") => <label className="text-sm font-bold text-slate-700">{label}<Input className="mt-1.5" type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required /></label>;
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editing ? "Edit Practice contest" : "Create Practice contest"}</DialogTitle><DialogDescription>All monetary values are exact six-decimal Demo USDT amounts.</DialogDescription></DialogHeader><form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">{field("publicId", "Public ID")}{field("instrumentCode", "Active instrument code")}{field("title", "Title")}{field("question", "Question")}<label className="text-sm font-bold text-slate-700">Entry fee (Demo USDT)<Input className="mt-1.5" inputMode="decimal" placeholder="50.000000" value={form.entryCredits} onChange={(event) => setForm({ ...form, entryCredits: event.target.value })} required /></label><label className="text-sm font-bold text-slate-700">Prize pool (Demo USDT)<Input className="mt-1.5" inputMode="decimal" placeholder="1000.000000" value={form.prizePoolCredits} onChange={(event) => setForm({ ...form, prizePoolCredits: event.target.value })} required /></label>{field("playerCapacity", "Player capacity", "number")}<label className="text-sm font-bold text-slate-700">Lifecycle mode<select className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-3" value={form.lifecycleMode} onChange={(event) => setForm({ ...form, lifecycleMode: event.target.value as PracticeContestDraft["lifecycleMode"] })}><option value="MANUAL">Manual</option><option value="SCHEDULED">Scheduled</option></select></label>{field("contestType", "Contest type")}{field("opensAt", "Opens at", "datetime-local")}{form.lifecycleMode === "SCHEDULED" && field("liveAt", "Live at", "datetime-local")}{field("closesAt", "Closes at", "datetime-local")}{field("settlementSource", "Settlement source")}<DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={submitting}>{submitting ? "Saving…" : editing ? "Save Practice contest" : "Create Practice contest"}</Button></DialogFooter></form></DialogContent></Dialog>;
}

function Metric({ label, value }: { label: string; value: number }) { return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold text-slate-500">{label}</p><p className="mt-2 text-2xl font-black">{value}</p></div>; }
