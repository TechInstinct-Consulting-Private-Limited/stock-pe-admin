"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { CircleAlert, Pencil, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ApiRequest } from "@/services/api-client";
import { BulkScheduleDialog } from "./BulkScheduleDialog";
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

import { PracticeContestDetailsView } from "./PracticeContestDetailsView";

import type {
  PracticeContestDetails,
} from "./practice-contest.api";

import { WinnerConfigurationFields } from "./WinnerConfigurationFields";

import {
  defaultWinnerConfiguration,
  winnerConfigurationFromContest,
  buildWinnerPayload,
} from "./winner-configuration";


const blankSettlement = () => ({
  closingValue: "",
  settlementNotes: "",
  settlementSource: "",
  sourceReference: "",
  marketValueVerified: false,
});

const statuses: PracticeContestStatus[] = ["DRAFT", "SOON", "OPEN", "LIVE", "CLOSED", "SETTLED", "CANCELLED"];
const nextStatus: Partial<Record<PracticeContestStatus, PracticeContestStatus>> = {
  DRAFT: "SOON", SOON: "OPEN", OPEN: "LIVE", LIVE: "CLOSED",
};

const blankDraft = (): PracticeContestDraft => ({
  publicId: "",
  title: "",
  question: "",
  instrumentCode: "NIFTY50",

  entryCredits: "50.000000",
  prizePoolCredits: "1000.000000",
  playerCapacity: "100",

  lifecycleMode: "MANUAL",
  contestType: "CUSTOM",

  opensAt: "",
  liveAt: "",
  closesAt: "",

  settlementSource: "Verified market reference",
  status: "DRAFT",
  currency: "DEMO_USDT",

  ...defaultWinnerConfiguration(),
});

function toLocalInput(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function asDraft(
  contest: PracticeContest
): PracticeContestDraft {
  return {
    publicId: contest.public_id,
    title: contest.title,
    question: contest.question,

    instrumentCode: contest.instrument_code || "",

    entryCredits: contest.entry_credits,
    prizePoolCredits: contest.prize_pool_credits,

    playerCapacity: String(contest.player_capacity),

    lifecycleMode:
      contest.lifecycle_mode || "MANUAL",

    contestType:
      contest.contest_type || "CUSTOM",

    opensAt: toLocalInput(contest.opens_at),
    liveAt: toLocalInput(contest.live_at),
    closesAt: toLocalInput(contest.closes_at),

    settlementSource:
      contest.settlement_source ||
      "Verified market reference",

    status:
      contest.status === "SOON"
        ? "SOON"
        : "DRAFT",

    currency: "DEMO_USDT",

    ...winnerConfigurationFromContest(contest),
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

export function PracticeContestManagement({ request, apiBase }: { request: ApiRequest; apiBase: string }) {
  const [filter, setFilter] = useState("ALL");
  const [contests, setContests] = useState<PracticeContest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<"create" | "edit" | "details" | "settle" | null>(null);
  const [selected, setSelected] = useState<PracticeContest | null>(null);
const [detail, setDetail] =
  useState<PracticeContestDetails | null>(null);

const [detailError, setDetailError] = useState("");
  const [form, setForm] = useState<PracticeContestDraft>(blankDraft);
  const [submitting, setSubmitting] = useState(false);


 const [settlement, setSettlement] = useState(blankSettlement);
const [settlementError, setSettlementError] = useState("");


  const [bulkScheduleOpen, setBulkScheduleOpen] = useState(false);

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

const openEdit = (contest: PracticeContest) => {
  try {
    const draft = asDraft(contest);

    setError("");
    setSelected(contest);
    setForm(draft);
    setDialog("edit");
  } catch (caught) {
    setError(
      caught instanceof Error
        ? caught.message
        : "Unable to load contest configuration."
    );
  }
};
const openDetails = async (contest: PracticeContest) => {
  setSelected(contest);
  setDetail(null);
  setDetailError("");
  setDialog("details");

  try {
    const result = await getPracticeContestDetails(
      request,
      contest.public_id
    );

    if (!result.contest) {
      throw new Error("Contest details are unavailable.");
    }

    setDetail(result);

  } catch (caught) {
    setDetailError(
      caught instanceof Error
        ? caught.message
        : "Unable to load Practice contest details."
    );
  }
};

const save = async (event: FormEvent) => {
  event.preventDefault();

  if (submitting) return;

  setError("");
  setSubmitting(true);

  try {
    const winnerPayload = buildWinnerPayload(
      form,
      form.playerCapacity
    );

    const payload = {
      ...form,

      opensAt: toUtc(form.opensAt),
      liveAt: toUtc(form.liveAt),
      closesAt: toUtc(form.closesAt),

      ...winnerPayload,
    };

    if (dialog === "create") {
      await createPracticeContest(
        request,
        payload
      );
    } else if (dialog === "edit" && selected) {
      await updatePracticeContest(
        request,
        selected.public_id,
        payload
      );
    } else {
      throw new Error("Invalid contest action.");
    }

    setDialog(null);

    await load();
  } catch (caught) {
    setError(
      caught instanceof Error
        ? caught.message
        : "Practice contest could not be saved."
    );
  } finally {
    setSubmitting(false);
  }
};

const advance = async (contest: PracticeContest) => {
  if (contest.lifecycle_mode !== "MANUAL") {
    return;
  }

  const status = nextStatus[contest.status];

  if (!status) return;

  try {
    await updatePracticeContestStatus(
      request,
      contest.public_id,
      status
    );

    await load();
  } catch (caught) {
    setError(
      caught instanceof Error
        ? caught.message
        : "Practice contest status could not be updated."
    );
  }
};

 const settle = async (event: FormEvent) => {
  event.preventDefault();

  if (!selected || submitting) return;

  setSettlementError("");
  setSubmitting(true);

  try {
    await settlePracticeContest(
      request,
      selected.public_id,
      settlement
    );

    setDialog(null);
    setSettlement(blankSettlement());

    await load();
  } catch (caught) {
    setSettlementError(
      caught instanceof Error
        ? caught.message
        : "Practice contest could not be settled."
    );
  } finally {
    setSubmitting(false);
  }
};

  return <main className="min-h-screen bg-[#f3f7f5] p-5 text-slate-950 md:p-8"><section className="mx-auto max-w-7xl">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-6"><div>
      <p className="text-xs font-black uppercase tracking-[.16em] text-emerald-700">Operations / contests</p>
      <h1 className="mt-2 text-3xl font-black">Contest control room</h1>
      <p className="mt-2 text-sm text-slate-600">Schedule Practice prediction contests with live index snapshots, exact Demo USDT amounts, and verified market settlement.</p></div><div className="flex flex-wrap items-center gap-2"><div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-black"><span className="rounded-md bg-emerald-100 px-3 py-2 text-emerald-800">Practice · Demo USDT</span><span aria-disabled="true" className="cursor-not-allowed rounded-md px-3 py-2 text-slate-400">Real · Coming soon</span></div><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh</Button>

      <Button
  variant="outline"
  className="border-emerald-600 text-emerald-700"
  onClick={() => {
    setError("");
    setSelected(null);
    setForm(blankDraft());
    setDialog("create");
  }}
>
  Create Contest
</Button>

      <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setBulkScheduleOpen(true)}>Schedule multiple</Button></div></div>
    <div className="mt-5 grid gap-3 sm:grid-cols-2"><Metric label="Open Practice contests" value={totals.open} /><Metric label="Live Practice contests" value={totals.live} /></div>
    {error && <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><div className="flex gap-2"><CircleAlert className="shrink-0" size={18} /><div><p className="font-bold">{isModeDisabled(error) ? "Practice contests are currently disabled." : isAuthorizationError(error) ? "Your Admin session is not authorized for this request." : "Practice contest request failed."}</p><p className="mt-1">{error}</p></div></div></div>}
    <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-wrap gap-2 border-b border-slate-100 p-4"><button type="button" onClick={() => setFilter("ALL")} className={`rounded-full px-3 py-1.5 text-xs font-bold ${filter === "ALL" ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>All</button>{statuses.map((status) => <button key={status} type="button" onClick={() => setFilter(status)} className={`rounded-full px-3 py-1.5 text-xs font-bold ${filter === status ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>{status}</button>)}</div><div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Contest</TableHead><TableHead>Status</TableHead><TableHead>Schedule</TableHead><TableHead>Participation</TableHead><TableHead>Demo USDT</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>{contests.map((contest) => { const editable = ["DRAFT", "SOON"].includes(contest.status) && contest.player_count === 0; const next = contest.lifecycle_mode === "MANUAL" ? nextStatus[contest.status] : undefined;  return <TableRow key={contest.public_id}><TableCell className="min-w-[220px]"><p className="font-bold">{contest.title}</p><p className="mt-1 max-w-[280px] truncate text-xs text-slate-500">{contest.question}</p></TableCell><TableCell><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold">{contest.status}</span></TableCell><TableCell className="min-w-[170px] text-xs text-slate-600">{contest.opens_at ? new Date(contest.opens_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Not scheduled"}</TableCell><TableCell>{contest.player_count} / {contest.player_capacity}</TableCell><TableCell className="min-w-[160px]"><p className="font-bold">{formatPracticeDemoUsdt(contest.prize_pool_credits)} Demo USDT</p><p className="text-xs text-slate-500">Entry {formatPracticeDemoUsdt(contest.entry_credits)} Demo USDT</p></TableCell><TableCell className="min-w-[260px] text-right"><div className="flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => void openDetails(contest)}>Details</Button><Button size="sm" variant="outline" disabled={!editable} title={editable ? "Edit contest" : "Only empty DRAFT or SOON contests can be edited"} onClick={() => openEdit(contest)}><Pencil size={14} /> Edit</Button>{next && <Button size="sm" variant="outline" onClick={() => void advance(contest)}>{next}</Button>}{contest.status === "CLOSED" && <Button size="sm" onClick={() => { setSelected(contest);
      setSettlement(blankSettlement());
setSettlementError(""); setDialog("settle"); }}>Settle</Button>}</div></TableCell></TableRow>; })}{!loading && contests.length === 0 && <TableRow><TableCell colSpan={6} className="py-12 text-center text-slate-500">No Practice contests match this filter.</TableCell></TableRow>}{loading && <TableRow><TableCell colSpan={6} className="py-12 text-center text-slate-500">Loading Practice contests…</TableCell></TableRow>}</TableBody></Table></div></section>
    <BulkScheduleDialog open={bulkScheduleOpen} onOpenChange={setBulkScheduleOpen} request={request} apiBase={apiBase} onCreated={() => void load()} />
    <ContestFormDialog open={dialog === "create" || dialog === "edit"} editing={dialog === "edit"} form={form} setForm={setForm} submitting={submitting} onSubmit={save} onOpenChange={(open) => !open && setDialog(null)} />

<Dialog
  open={dialog === "details"}
  onOpenChange={(open) => {
    if (!open) setDialog(null);
  }}
>
  <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-5xl">

    <DialogHeader>

      <DialogTitle>
        {detail?.contest?.title ||
          selected?.title ||
          "Practice contest details"}
      </DialogTitle>

      <DialogDescription>
        Contest configuration, participant results
        and verified settlement accounting.
      </DialogDescription>

    </DialogHeader>

    {detailError ? (

      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
      >
        {detailError}
      </div>

    ) : detail?.contest ? (

      <PracticeContestDetailsView detail={detail} />

    ) : (

      <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">

        <RefreshCw
          size={18}
          className="animate-spin"
        />

        Loading verified contest details...

      </div>

    )}

    <DialogFooter>
      <Button
        type="button"
        variant="outline"
        onClick={() => setDialog(null)}
      >
        Close
      </Button>
    </DialogFooter>

  </DialogContent>
</Dialog>


    <Dialog
  open={dialog === "settle"}
  onOpenChange={(open) => {
    if (!open && !submitting) setDialog(null);
  }}
>
  <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
    <DialogHeader>
      <DialogTitle>Resolve Contest Settlement</DialogTitle>

      <DialogDescription>
        Verify the market result before finalizing
        Practice contest rewards.
      </DialogDescription>
    </DialogHeader>

    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="font-bold text-slate-900">
        {selected?.title}
      </p>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Contest status
        </span>

        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
          {selected?.status}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          Target time (IST)
        </span>

        <span className="text-right text-xs font-semibold">
          {selected?.closes_at
            ? new Date(selected.closes_at).toLocaleString(
                "en-IN",
                { timeZone: "Asia/Kolkata" }
              )
            : "Not available"}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Participants
        </span>

        <span className="text-xs font-semibold">
          {selected?.player_count} / {selected?.player_capacity}
        </span>
      </div>
    </div>

    <form onSubmit={settle} className="space-y-4">

      <label className="block text-sm font-bold text-slate-700">
        Final market value *

        <Input
          className="mt-1.5"
          inputMode="decimal"
          value={settlement.closingValue}
          onChange={(event) =>
            setSettlement({
              ...settlement,
              closingValue: event.target.value,
              marketValueVerified: false,
            })
          }
          placeholder="25728.5500"
          disabled={submitting}
          required
        />
      </label>

      <label className="block text-sm font-bold text-slate-700">
        Market data source *

        <select
          className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
          value={settlement.settlementSource}
          onChange={(event) =>
            setSettlement({
              ...settlement,
              settlementSource: event.target.value,
              marketValueVerified: false,
            })
          }
          disabled={submitting}
          required
        >
          <option value="">Select market source</option>
          <option value="NSE">NSE</option>
          <option value="BSE">BSE</option>
          <option value="DHAN">Dhan Market Data</option>
          <option value="OTHER">Other verified source</option>
        </select>
      </label>

      <label className="block text-sm font-bold text-slate-700">
        Source reference *

        <Input
          className="mt-1.5"
          value={settlement.sourceReference}
          onChange={(event) =>
            setSettlement({
              ...settlement,
              sourceReference: event.target.value,
              marketValueVerified: false,
            })
          }
          placeholder="Official URL or provider reference"
          maxLength={500}
          disabled={submitting}
          required
        />
      </label>

      <label className="block text-sm font-bold text-slate-700">
        Manual settlement reason *

        <textarea
          className="mt-1.5 min-h-[90px] w-full resize-y rounded-md border border-slate-200 p-3 text-sm"
          value={settlement.settlementNotes}
          onChange={(event) =>
            setSettlement({
              ...settlement,
              settlementNotes: event.target.value,
            })
          }
          placeholder="Explain why manual settlement is required..."
          minLength={10}
          maxLength={1000}
          disabled={submitting}
          required
        />
      </label>

      <label className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-emerald-600"
          checked={settlement.marketValueVerified}
          onChange={(event) =>
            setSettlement({
              ...settlement,
              marketValueVerified: event.target.checked,
            })
          }
          disabled={submitting}
          required
        />

        <span className="text-sm text-slate-700">
          I have verified the market value for the
          scheduled target time.
        </span>
      </label>

      <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
        <CircleAlert size={18} className="shrink-0" />

        <p>
          Settlement finalizes rankings and distributes
          Demo USDT rewards. This action cannot be undone
          through this dialog.
        </p>
      </div>

      {settlementError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700"
        >
          {settlementError}
        </div>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={() => setDialog(null)}
        >
          Cancel
        </Button>

        <Button
          type="submit"
          className="bg-emerald-600 hover:bg-emerald-700"
          disabled={
            submitting ||
            !settlement.marketValueVerified ||
            !settlement.closingValue.trim() ||
            !settlement.settlementSource ||
            !settlement.sourceReference.trim() ||
            settlement.settlementNotes.trim().length < 10
          }
        >
          {submitting
            ? "Settling..."
            : "Confirm Manual Settlement"}
        </Button>
      </DialogFooter>

    </form>
  </DialogContent>
</Dialog>

  </section></main>;
}

function ContestFormDialog({ open, editing, form, setForm, submitting, onSubmit, onOpenChange }: { open: boolean; editing: boolean; form: PracticeContestDraft; setForm: (value: PracticeContestDraft) => void; submitting: boolean; onSubmit: (event: FormEvent) => void; onOpenChange: (open: boolean) => void }) {
const field = (
  key:
    | "publicId"
    | "instrumentCode"
    | "title"
    | "question"
    | "playerCapacity"
    | "contestType"
    | "opensAt"
    | "liveAt"
    | "closesAt"
    | "settlementSource",
  label: string,
  type = "text"
) => (
  <label className="text-sm font-bold text-slate-700">
    {label}

    <Input
      className="mt-1.5"
      type={type}
      value={form[key]}
      onChange={(event) =>
        setForm({
          ...form,
          [key]: event.target.value,
        })
      }
      required
    />
  </label>
);
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{editing ? "Edit Practice contest" : "Create Practice contest"}</DialogTitle><DialogDescription>All monetary values are exact six-decimal Demo USDT amounts.</DialogDescription></DialogHeader><form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-2">{field("publicId", "Public ID")}{field("instrumentCode", "Active instrument code")}{field("title", "Title")}{field("question", "Question")}<label className="text-sm font-bold text-slate-700">Entry fee (Demo USDT)<Input className="mt-1.5" inputMode="decimal" placeholder="50.000000" value={form.entryCredits} onChange={(event) => setForm({ ...form, entryCredits: event.target.value })} required /></label>

<label className="text-sm font-bold text-slate-700">
  Prize pool (Demo USDT)

  <Input
    className="mt-1.5"
    inputMode="decimal"
    placeholder="1000.000000"
    value={form.prizePoolCredits}
    disabled={
      submitting ||
      (
        editing &&
        form.status === "SOON" &&
        form.winnerPolicy === "ACCURACY_HYBRID_V2"
      )
    }
    onChange={(event) =>
      setForm({
        ...form,
        prizePoolCredits: event.target.value,
      })
    }
    required
  />
</label>




  <label className="text-sm font-bold text-slate-700">
  Player capacity

  <Input
    className="mt-1.5"
    type="number"
    min="1"
    value={form.playerCapacity}
    disabled={
      submitting ||
      (
        editing &&
        form.status === "SOON" &&
        form.winnerPolicy === "ACCURACY_HYBRID_V2"
      )
    }
    onChange={(event) =>
      setForm({
        ...form,
        playerCapacity: event.target.value,
      })
    }
    required
  />
</label>




  <label className="text-sm font-bold text-slate-700">Lifecycle mode<select className="mt-1.5 h-10 w-full rounded-md border border-slate-200 bg-white px-3" value={form.lifecycleMode} onChange={(event) => setForm({ ...form, lifecycleMode: event.target.value as PracticeContestDraft["lifecycleMode"] })}><option value="MANUAL">Manual</option><option value="SCHEDULED">Scheduled</option></select></label>{field("contestType", "Contest type")}{field("opensAt", "Opens at", "datetime-local")}{form.lifecycleMode === "SCHEDULED" && field("liveAt", "Live at", "datetime-local")}{field("closesAt", "Closes at", "datetime-local")}{field("settlementSource", "Settlement source")}


  <div className="sm:col-span-2">
  <WinnerConfigurationFields
    value={form}
    playerCapacity={form.playerCapacity}
    disabled={
      submitting ||
      (editing && form.status === "SOON")
    }
    onChange={(configuration) =>
      setForm({
        ...form,
        ...configuration,
      })
    }
  />
</div>



  <DialogFooter className="sm:col-span-2"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" disabled={submitting}>{submitting ? "Saving…" : editing ? "Save Practice contest" : "Create Practice contest"}</Button></DialogFooter></form></DialogContent></Dialog>;
}

function Metric({ label, value }: { label: string; value: number }) { return <div className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs font-bold text-slate-500">{label}</p><p className="mt-2 text-2xl font-black">{value}</p></div>; }
