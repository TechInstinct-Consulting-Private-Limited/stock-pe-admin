"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Flag, LockKeyhole, ShieldCheck, TimerReset } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ApiRequest } from "@/services/api-client";
import { useMarketFeed, marketSocketUrl, selectMarketQuote, marketTime, priceDirectionClass } from "./useLiveMarketFeed";
import {
  createPracticeBulkScheduledContests,
  previewPracticeBulkSchedule,
  normalizePracticeDemoUsdtAmount,
  type PracticeBulkScheduleInput,
  type PracticeSchedulePreviewInput,
  type PracticeSchedulePreview,
} from "./practice-contest.api";

import { WinnerConfigurationFields } from "./WinnerConfigurationFields";

import {
  getPracticeContestPreset,
  type PracticeContestPreset,
  buildWinnerPayload,
} from "./winner-configuration";

import type {
  PracticeWinnerConfiguration,
} from "./practice-contest.api";

type Instrument = { instrumentCode: string; name: string; quote?: { value?: string; change?: string; isPositive?: boolean; provider?: string; quoteUpdatedAt?: string; exchangeUpdatedAt?: string } };

const templates = [
  { value: "DAY_OPEN", label: "Day Open Prediction", detail: "Target 9:15 AM · entries lock 8:59 AM", opens: "Previous trading day · 3:31 PM", locks: "Target day · 8:59 AM", target: "Target day · 9:15 AM" },
  { value: "ONE_HOUR", label: "10 AM Prediction", detail: "Target 10:00 AM · entries lock 8:59 AM", opens: "Previous trading day · 3:31 PM", locks: "Target day · 8:59 AM", target: "Target day · 10:00 AM" },
  { value: "MIDDAY", label: "Midday Prediction", detail: "Target 12:00 PM · entries lock 10:45 AM", opens: "Target day · 9:15 AM", locks: "Target day · 10:45 AM", target: "Target day · 12:00 PM" },
  { value: "CLOSING", label: "Closing Prediction", detail: "Target 3:30 PM · entries lock 2:59 PM", opens: "Previous trading day · 3:31 PM", locks: "Target day · 2:59 PM", target: "Target day · 3:30 PM" },
  { value: "NEXT_DAY_CLOSE", label: "Next-day Closing Prediction", detail: "Target next trading-day close · entries lock 2:59 PM on previous trading day", opens: "Previous trading day · 9:15 AM", locks: "Previous trading day · 2:59 PM", target: "Target day · 3:30 PM" },
  { value: "CUSTOM", label: "Custom schedule", detail: "Set every lifecycle time manually", opens: "Selected open time", locks: "Selected lock time", target: "Selected target time" },
] as const;

type ContestType = (typeof templates)[number]["value"];
type ScheduleForm = {
  instrumentCode: string; startDate: string; endDate: string; tradingDays: string; contestType: ContestType;
  mode: "calendar" | "trading"; allowStartedEntries: boolean;
  opensTime: string; liveTime: string; closesTime: string; entryCredits: string;
  prizePoolCredits: string; playerCapacity: string; excludedDates: string;
};

type PresetSelection = PracticeContestPreset | "CUSTOM";

const DAY_MS = 86_400_000;
const dateOnly = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
};

const initialForm = (): ScheduleForm => {
  const startDate = dateOnly(new Date(Date.now() + DAY_MS));
  const endDate = new Date(Date.parse(`${startDate}T00:00:00Z`) + 30 * DAY_MS).toISOString().slice(0, 10);
  const { entryCredits, prizePoolCredits, playerCapacity } = getPracticeContestPreset("BEGINNER");

  return {
    instrumentCode: "NIFTY50", mode: "calendar", startDate, endDate,
    tradingDays: "10", allowStartedEntries: false, contestType: "CLOSING",
    opensTime: "09:15", liveTime: "15:15", closesTime: "15:25",
    entryCredits, prizePoolCredits, playerCapacity, excludedDates: "",
  };
};

const presetOptions = [
  { key: "BEGINNER", label: "Beginner" },
  { key: "STANDARD", label: "Standard" },
  { key: "ADVANCED", label: "Advanced" },
] as const;

const selectClass = "h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-bold";

type PreviewResult = {
  input: PracticeSchedulePreviewInput;
  revision: number;
  schedule: PracticeSchedulePreview | null;
  error: string;
};
type Review = {
  input: PracticeSchedulePreviewInput;
  payload: PracticeBulkScheduleInput;
  schedule: PracticeSchedulePreview;
};

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function formatIst(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
  });
}

function scheduleSignature(schedule: PracticeSchedulePreview) {
  return JSON.stringify({
    items: schedule.items.map(({ date, opensAt, liveAt, closesAt, contestType }) =>
      [date, opensAt, liveAt, closesAt, contestType]),
    skipped: schedule.skipped.map(({ date, reason }) => [date, reason]),
  });
}

function Timeline({ template }: { template: (typeof templates)[number] }) {
  const milestones = [
    ["Entries open", template.opens, TimerReset, "text-amber-600 bg-amber-100"],
    ["Prediction locks", template.locks, LockKeyhole, "text-sky-600 bg-sky-100"],
    ["Target & settlement", template.target, Flag, "text-emerald-700 bg-emerald-100"],
  ] as const;
  return <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4"><p className="mb-4 text-xs font-black uppercase tracking-[.14em] text-amber-900">Automated contest timeline</p><div className="grid gap-3 md:grid-cols-3">{milestones.map(([label, value, Icon, tone]) => <div key={label} className="rounded-xl bg-white/70 p-3"><div className="flex items-center gap-2"><span className={`grid size-8 place-items-center rounded-full ${tone}`}><Icon size={15} /></span><span className="text-sm font-black text-slate-900">{label}</span></div><p className="mt-2 text-sm font-bold text-slate-700">{value}</p></div>)}</div></section>;
}

export function BulkScheduleDialog({ open, onOpenChange, request, apiBase, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; request: ApiRequest; apiBase: string; onCreated: (publicIds: string[]) => void }) {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const marketFeed = useMarketFeed(open ? marketSocketUrl(apiBase) : null);
  const [instrumentError, setInstrumentError] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState<ScheduleForm>(initialForm);
  const [preset, setPreset] = useState<PresetSelection>("BEGINNER");
  const [showWinnerRules, setShowWinnerRules] = useState(false);
  const [winnerConfiguration, setWinnerConfiguration] =
    useState<PracticeWinnerConfiguration>(() => getPracticeContestPreset("BEGINNER").winnerConfiguration);
  const [previewResult, setPreviewResult] = useState<PreviewResult | null>(null);
  const [revision, setRevision] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const submitLock = useRef(false);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`${apiBase.replace(/\/$/, "")}/market/search?q=all`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load supported indices.");
        return response.json();
      })
      .then((data: unknown) => {
        if (controller.signal.aborted) return;
        const payload = data as { data?: Instrument[] };
        const items = Array.isArray(payload.data) ? payload.data : [];
        setInstruments(items);
        setInstrumentError(items.length ? "" : "No supported indices are available.");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setInstruments([]);
        setInstrumentError("Could not load supported indices. Reopen the dialog to retry.");
      });
    return () => controller.abort();
  }, [open, apiBase]);

  const { mode, startDate, endDate, tradingDays, allowStartedEntries, contestType,
    opensTime, liveTime, closesTime, excludedDates } = form;

  const validation = useMemo((): { input: PracticeSchedulePreviewInput | null; error: string } => {
    if (!validDate(startDate)) return { input: null, error: "Enter a valid start target date." };
    const exclusions = [...new Set(excludedDates.split(",").map((value) => value.trim()).filter(Boolean))];
    if (exclusions.some((date) => !validDate(date))) {
      return { input: null, error: "Excluded dates must be valid YYYY-MM-DD dates." };
    }

    if (contestType === "CUSTOM") {
      const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (![opensTime, liveTime, closesTime].every((time) => timePattern.test(time)) ||
          !(opensTime < liveTime && liveTime < closesTime)) {
        return { input: null, error: "Entries must open before prediction lock, and lock before target time." };
      }
    }

    const base = {
      startDate, contestType: contestType === "CUSTOM" ? undefined : contestType,
      opensTime, liveTime, closesTime, excludedDates: exclusions,
    };

    if (mode === "calendar") {
      if (!validDate(endDate)) return { input: null, error: "Enter a valid end target date." };
      const days = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / DAY_MS + 1;
      if (days < 1 || days > 31) return { input: null, error: "Calendar range must contain 1 to 31 days." };
      return { input: { ...base, endDate, allowStartedEntries }, error: "" };
    }

    const count = Number(tradingDays);
    if (!Number.isInteger(count) || count < 1 || count > 31) {
      return { input: null, error: "Trading days must be between 1 and 31." };
    }
    return { input: { ...base, tradingDays: count }, error: "" };
  }, [mode, startDate, endDate, tradingDays, allowStartedEntries, contestType,
    opensTime, liveTime, closesTime, excludedDates]);

  const previewInput = validation.input;

  useEffect(() => {
    if (!open || !previewInput) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await previewPracticeBulkSchedule(request, previewInput);
        if (active) setPreviewResult({ input: previewInput, revision, schedule: result.schedule, error: "" });
      } catch (error) {
        if (active) setPreviewResult({
          input: previewInput, revision, schedule: null,
          error: error instanceof Error ? error.message : "Unable to calculate schedule preview.",
        });
      }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [open, request, previewInput, revision]);

  const currentPreview = previewResult && previewResult.input === previewInput && previewResult.revision === revision
    ? previewResult : null;
  const schedulePreview = currentPreview?.schedule ?? null;
  const displayedSchedule = review?.schedule ?? schedulePreview;
  const previewLoading = !!previewInput && !currentPreview;
  const preview = displayedSchedule?.items.map((item) => item.date) ?? [];
  const selectedTemplate = templates.find((template) => template.value === form.contestType) || templates[0];
  const selectedInstrument = instruments.find((item) => item.instrumentCode === form.instrumentCode);
  const visibleInstruments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return query ? instruments.filter((item) => `${item.name} ${item.instrumentCode}`.toLowerCase().includes(query)) : instruments;
  }, [instruments, searchQuery]);

  const configuration = useMemo(() => {
    try {
      return {
        values: {
          ...buildWinnerPayload(winnerConfiguration, form.playerCapacity),
          entryCredits: normalizePracticeDemoUsdtAmount(form.entryCredits),
          prizePoolCredits: normalizePracticeDemoUsdtAmount(form.prizePoolCredits),
          playerCapacity: Number(form.playerCapacity),
        },
        error: "",
      };
    } catch (error) {
      return { values: null, error: error instanceof Error ? error.message : "Invalid contest configuration." };
    }
  }, [winnerConfiguration, form.entryCredits, form.prizePoolCredits, form.playerCapacity]);

  const previewReady = !!(previewInput && schedulePreview?.items.length && selectedInstrument && configuration.values);

  function update<K extends keyof ScheduleForm>(key: K, value: ScheduleForm[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (key === "entryCredits" || key === "prizePoolCredits" || key === "playerCapacity") setPreset("CUSTOM");
  }

  function choosePreset(key: PresetSelection) {
    setPreset(key);
    if (key === "CUSTOM") return;
    const selected = getPracticeContestPreset(key);
    setForm((previous) => ({
      ...previous, entryCredits: selected.entryCredits, prizePoolCredits: selected.prizePoolCredits,
      playerCapacity: selected.playerCapacity,
    }));
    setWinnerConfiguration(selected.winnerConfiguration);
  }

  const resetDialog = () => {
    setSearchQuery("");
    setPreviewResult(null);
    setReview(null);
    setShowWinnerRules(false);
    setInstruments([]);
    setInstrumentError("");
  };
  const handleOpenChange = (nextOpen: boolean) => {
    if (submitLock.current) return;
    if (!nextOpen) resetDialog();
    onOpenChange(nextOpen);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitLock.current || saving) return;

    if (!review) {
      if (!previewReady || !previewInput || !schedulePreview || !configuration.values || !selectedInstrument) return;
      setReview({
        input: previewInput,
        schedule: schedulePreview,
        payload: {
          ...previewInput, ...configuration.values,
          instrumentCode: form.instrumentCode,
          settlementSource: "Automatic market snapshot near scheduled close",
        },
      });
      return;
    }

    submitLock.current = true;
    setSaving(true);
    let creationAttempted = false;
    let created = false;
    let createdPublicIds: string[] = [];
    try {
      const fresh = await previewPracticeBulkSchedule(request, review.input);
      if (scheduleSignature(fresh.schedule) !== scheduleSignature(review.schedule) || !fresh.schedule.items.length) {
        setPreviewResult({ input: review.input, revision, schedule: fresh.schedule, error: "" });
        setReview(null);
        toast.error("The schedule changed. Review the updated dates before confirming.");
        return;
      }

      creationAttempted = true;
      const result = await createPracticeBulkScheduledContests(request, review.payload);
      created = true;
      createdPublicIds = result.schedule.created.map((item) => item.publicId);
      toast.success(`${result.schedule.created.length} contests scheduled. ${result.schedule.skipped.length} date(s) skipped.`);
      if (result.schedule.created.length !== review.schedule.items.length) {
        toast.warning("The final count differs from the review. Check the contest list.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not schedule contests.");
      if (creationAttempted) toast.error("Check the contest list before retrying creation.");
      setReview(null);
      setPreviewResult(null);
      setRevision((value) => value + 1);
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
    if (created) {
      resetDialog();
      onOpenChange(false);
      onCreated(createdPublicIds);
    }
  };

  return <Dialog open={open} onOpenChange={handleOpenChange}><DialogContent className="max-h-[92vh] overflow-y-auto p-0 sm:max-w-4xl"><DialogHeader className="border-b border-slate-100 px-6 pb-5 pt-6"><div className="flex items-start gap-3"><span className="grid size-11 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><CalendarDays size={22} /></span><div><DialogTitle className="text-2xl">Schedule Practice Contests</DialogTitle><DialogDescription className="mt-1.5 max-w-2xl">Create Demo USDT contests for upcoming market days. All schedule times are in IST.</DialogDescription></div></div></DialogHeader><form onSubmit={submit} className="space-y-5 px-6 py-5">
    <fieldset disabled={saving || review !== null} className="min-w-0 space-y-5">
    <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"><p className="text-sm font-extrabold text-slate-900">Select index</p><p className="mt-1 text-xs font-medium text-slate-500">Choose the market index for every contest in this schedule.</p><Input className="mt-3 h-9 bg-white text-xs" placeholder="Search supported indices (e.g. NIFTY, SENSEX, BANK)..." value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} /><div className="mt-3 grid max-h-60 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 md:grid-cols-3">{visibleInstruments.map((instrument) => <IndexCard key={instrument.instrumentCode} instrument={instrument} live={selectMarketQuote(marketFeed, instrument.instrumentCode, instrument.quote?.exchangeUpdatedAt ?? instrument.quote?.quoteUpdatedAt)} selected={form.instrumentCode === instrument.instrumentCode} onSelect={() => update("instrumentCode", instrument.instrumentCode)} />)}{instrumentError ? <p className="col-span-full py-3 text-xs text-rose-700">{instrumentError}</p> : visibleInstruments.length === 0 && <p className="col-span-full py-3 text-xs text-slate-500">{instruments.length ? "No supported index matches this search." : "Loading supported indices..."}</p>}</div></section>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Contest type">
        <select className={selectClass} value={form.contestType} onChange={(event) => update("contestType", event.target.value as ContestType)}>
          {templates.map((template) => <option key={template.value} value={template.value}>{template.label}</option>)}
        </select>
      </Field>
      <Field label="Scheduling mode">
        <select className={selectClass} value={form.mode} onChange={(event) => update("mode", event.target.value as ScheduleForm["mode"])}>
          <option value="calendar">Calendar range (max 31 days)</option>
          <option value="trading">Trading days (max 31)</option>
        </select>
      </Field>
      <Field label="Start target date"><Input type="date" value={form.startDate} onChange={(event) => update("startDate", event.target.value)} required /></Field>
      {form.mode === "calendar"
        ? <Field label="End target date"><Input type="date" min={form.startDate} value={form.endDate} onChange={(event) => update("endDate", event.target.value)} required /></Field>
        : <Field label="Trading days (max 31)"><Input type="number" min="1" max="31" value={form.tradingDays} onChange={(event) => update("tradingDays", event.target.value)} required /></Field>}
    </div>
    {form.mode === "calendar" && (
      <label className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
        <input type="checkbox" className="mt-1 size-4 accent-emerald-600" checked={form.allowStartedEntries} onChange={(event) => update("allowStartedEntries", event.target.checked)} />
        <span><span className="block text-sm font-bold text-slate-900">Include already-open entry windows</span><span className="mt-1 block text-xs text-slate-600">Only contests whose prediction lock time has not passed.</span></span>
      </label>
    )}
    <Field label="Excluded exchange holidays (optional)">
      <Input placeholder="YYYY-MM-DD, YYYY-MM-DD" value={form.excludedDates} onChange={(event) => update("excludedDates", event.target.value)} />
      <span className="mt-1 block text-xs font-medium text-slate-500">Weekends are excluded automatically. Enter exchange holidays manually.</span>
    </Field>
    {form.contestType === "CUSTOM" && (
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Entries open (IST)"><Input type="time" value={form.opensTime} onChange={(event) => update("opensTime", event.target.value)} required /></Field>
        <Field label="Prediction locks (IST)"><Input type="time" value={form.liveTime} onChange={(event) => update("liveTime", event.target.value)} required /></Field>
        <Field label="Target & settlement (IST)"><Input type="time" value={form.closesTime} onChange={(event) => update("closesTime", event.target.value)} required /></Field>
      </div>
    )}

    <section className="space-y-3 border-t border-slate-100 pt-4">
      <p className="text-sm font-extrabold text-slate-900">Contest configuration</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {presetOptions.map(({ key, label }) => {
          const option = getPracticeContestPreset(key);
          const selected = preset === key;
          return (
            <button key={key} type="button" aria-pressed={selected} onClick={() => choosePreset(key)}
              className={`rounded-xl border p-3 text-left transition-all ${selected ? "border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500" : "border-slate-200 bg-white hover:border-emerald-300"}`}>
              <span className="flex items-center gap-2">
                <span className={`grid size-4 place-items-center rounded-full border-2 ${selected ? "border-emerald-600" : "border-slate-300"}`}>{selected && <span className="size-2 rounded-full bg-emerald-600" />}</span>
                <span className="text-sm font-extrabold text-slate-900">{label}</span>
              </span>
              <span className="mt-2 block text-xs font-medium text-slate-500">Prize pool</span>
              <span className="block text-xl font-black text-emerald-700">{option.prizePoolCredits} <span className="text-xs">USDT</span></span>
              <span className="mt-1 block text-xs font-semibold text-slate-600">{option.entryCredits} entry · {option.playerCapacity} players</span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500">Selected configuration: <strong className="text-slate-700">{presetOptions.find((item) => item.key === preset)?.label ?? "Custom"}</strong></span>
        <button type="button" className="font-bold text-emerald-700" onClick={() => choosePreset("CUSTOM")}>Customize</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Entry fee (Demo USDT)"><Input inputMode="decimal" value={form.entryCredits} onChange={(event) => update("entryCredits", event.target.value)} required /></Field>
        <Field label="Prize pool (Demo USDT)"><Input inputMode="decimal" value={form.prizePoolCredits} onChange={(event) => update("prizePoolCredits", event.target.value)} required /></Field>
        <Field label="Player capacity"><Input type="number" min="2" value={form.playerCapacity} onChange={(event) => update("playerCapacity", event.target.value)} required /></Field>
      </div>
    </section>

    <section className="rounded-2xl border border-slate-200 bg-white p-4">
      <button type="button" aria-expanded={showWinnerRules} onClick={() => setShowWinnerRules((value) => !value)} className="flex w-full items-center gap-3 text-left">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><ShieldCheck size={20} /></span>
        <span className="flex-1"><span className="block font-bold text-slate-900">Winner Eligibility &amp; Prize Rules</span><span className="block text-xs text-slate-500">{winnerConfiguration.winnerPolicy === "ACCURACY_HYBRID_V2" ? "Accuracy Hybrid V2" : "Legacy Closest"}</span></span>
        {showWinnerRules ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <div><p className="text-xs text-slate-500">Min. participants</p><p className="text-lg font-black text-slate-900">{winnerConfiguration.minimumParticipants ?? "—"}</p></div>
        <div><p className="text-xs text-slate-500">Accuracy tolerance</p><p className="text-lg font-black text-slate-900">{winnerConfiguration.maxPredictionErrorBps != null && winnerConfiguration.maxPredictionErrorBps.trim() !== "" && Number.isFinite(Number(winnerConfiguration.maxPredictionErrorBps)) ? `±${(Number(winnerConfiguration.maxPredictionErrorBps) / 100).toFixed(2)}%` : "—"}</p></div>
        <div><p className="text-xs text-slate-500">Max. paid ranks</p><p className="text-lg font-black text-slate-900">{winnerConfiguration.maxPaidWinners ?? "—"}</p></div>
      </div>
      {showWinnerRules ? (
        <div className="mt-4 border-t border-slate-100 pt-4">
            <WinnerConfigurationFields
              embedded
              value={winnerConfiguration}
              playerCapacity={form.playerCapacity}
              onChange={(value) => {
                setWinnerConfiguration(value);
                setPreset("CUSTOM");
              }}
              disabled={saving}
            />
        </div>
      ) : (
        <button type="button" className="mt-3 flex items-center gap-1 text-sm font-bold text-emerald-700" onClick={() => setShowWinnerRules(true)}>View or edit prize distribution <ChevronDown size={14} /></button>
      )}
      {configuration.error && <p role="alert" className="mt-3 text-sm text-rose-700">{configuration.error}</p>}
    </section>
    </fieldset>

    {form.contestType !== "CUSTOM" && <Timeline template={selectedTemplate} />}
    {validation.error ? (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{validation.error}</div>
    ) : previewLoading && !review ? (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">Calculating eligible trading days...</div>
    ) : currentPreview?.error && !review ? (
      <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
        {currentPreview.error}
        <Button type="button" variant="outline" className="ml-3" onClick={() => setRevision((value) => value + 1)}>Retry preview</Button>
      </div>
    ) : displayedSchedule ? (
      <><Preview preview={preview} />{preview.length === 0 && <p className="text-sm text-amber-700">No eligible contests in the selected date range.</p>}</>
    ) : null}

{displayedSchedule && displayedSchedule.skipped.length > 0 && (
  <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
    <p className="text-sm font-bold text-amber-900">
      Skipped dates ({displayedSchedule.skipped.length})
    </p>

    <div className="mt-3 max-h-40 space-y-2 overflow-y-auto">
      {displayedSchedule.skipped.map((item) => (
        <div
          key={item.date}
          className="flex justify-between gap-3 text-xs text-amber-800"
        >
          <span>{item.date}</span>
          <span>{item.reason.replace(/_/g, " ")}</span>
        </div>
      ))}
    </div>
  </section>
)}
    {review && (
      <section className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4">
        <p className="font-bold text-emerald-900">Confirm contest scheduling</p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-slate-500">Index</dt><dd className="font-bold">{selectedInstrument?.name ?? review.payload.instrumentCode}</dd>
          <dt className="text-slate-500">Contest type</dt><dd className="font-bold">{selectedTemplate.label}</dd>
          <dt className="text-slate-500">Contest count</dt><dd className="font-bold">{review.schedule.items.length}</dd>
          <dt className="text-slate-500">Entry / Pool / Capacity</dt><dd className="font-bold">{review.payload.entryCredits} / {review.payload.prizePoolCredits} / {review.payload.playerCapacity}</dd>
        </dl>
        <details className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-bold text-slate-700">View exact schedule (IST)</summary>
          <div className="mt-2 max-h-56 overflow-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead><tr><th className="p-2">Target date</th><th className="p-2">Entries open</th><th className="p-2">Prediction locks</th><th className="p-2">Target</th></tr></thead>
              <tbody>{review.schedule.items.map((item) => (
                <tr key={item.date} className="border-t border-slate-100">
                  <td className="p-2 font-bold">{item.date}</td><td className="p-2">{formatIst(item.opensAt)}</td><td className="p-2">{formatIst(item.liveAt)}</td><td className="p-2">{formatIst(item.closesAt)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </details>
        <p className="text-xs text-slate-500">The schedule is checked again before creation. If the dates change, review them again.</p>
      </section>
    )}
    <DialogFooter className="sticky bottom-0 -mx-6 border-t border-slate-100 bg-white px-6 pb-5 pt-4">
      <Button type="button" variant="outline" disabled={saving} onClick={() => review ? setReview(null) : handleOpenChange(false)}>{review ? "Back to editing" : "Cancel"}</Button>
      <Button type="submit" className="bg-emerald-600 hover:bg-emerald-700" disabled={saving || (!review && !previewReady)}>
        {saving ? "Verifying and scheduling..." : review ? `Confirm ${review.schedule.items.length} contests` : previewLoading ? "Calculating..." : previewReady ? `Review ${preview.length} contests` : "Review contests"}
      </Button>
    </DialogFooter>
  </form></DialogContent></Dialog>;
}

function IndexCard({ instrument, live, selected, onSelect }: { instrument: Instrument; live: ReturnType<typeof selectMarketQuote>; selected: boolean; onSelect: () => void }) {
  const snapshot = instrument.quote?.provider === "fallback" ? undefined : instrument.quote;
  const price = live.quote ? live.quote.value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : snapshot?.value;
  const percent = live.quote?.changePercent;
  const change = live.quote ? (percent == null ? null : `${percent >= 0 ? "+" : ""}${percent.toFixed(2)}%`) : snapshot?.change;
  const positive = live.quote ? (percent ?? 0) >= 0 : snapshot?.isPositive !== false;
  return (
    <button type="button" onClick={onSelect} className={`min-h-24 rounded-xl border p-3 text-left transition-all ${selected ? "border-emerald-500 bg-white ring-1 ring-emerald-500 shadow-sm" : "border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30"}`}>
      <span className="flex items-center gap-2"><span className={`grid size-4 place-items-center rounded-full border-2 ${selected ? "border-emerald-600" : "border-slate-300"}`}>{selected && <span className="size-2 rounded-full bg-emerald-600" />}</span><span className="text-sm font-extrabold text-slate-900">{instrument.name}</span></span>
      <span className={`mt-3 block text-xl font-black tracking-tight tabular-nums transition-colors motion-reduce:transition-none ${priceDirectionClass(live.direction)}`}>{price ? `₹${price}` : "Unavailable"}</span>
      {change && <span className={`mt-1 block text-sm font-bold ${positive ? "text-emerald-600" : "text-rose-600"}`}>{positive ? "▲" : "▼"} {change}</span>}
      <span className={`mt-1 block text-[10px] font-medium ${live.recent ? "text-slate-500" : "text-amber-700"}`}>{price ? live.label : "Market data unavailable"}{live.quote ? ` · ${marketTime(live.quote.observedAt)} IST` : ""}</span>
    </button>
  );
}


function Preview({ preview }: { preview: string[] }) { return <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4"><div className="flex gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><CheckCircle2 size={19} /></span><div className="min-w-0"><p className="font-black text-emerald-950">Preview · {preview.length} eligible market day(s)</p><div className="mt-3 flex flex-wrap gap-2">{preview.map((date) => <span key={date} className="rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-800 shadow-sm">{date}</span>)}</div><p className="mt-3 text-xs text-emerald-800">Exchange holidays must be entered above until an official NSE holiday calendar is connected.</p></div></div></section>; }



function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block text-sm font-bold text-slate-800"><span className="mb-1.5 block">{label}</span>{children}</label>; }
