"use client";

import {
  ShieldCheck,
  Trophy,
  Users,
  Target,
  Wallet,
  CircleAlert,
} from "lucide-react";

import {
  formatPracticeDemoUsdt,
  type PracticeContestDetails,
} from "./practice-contest.api";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Props = {
  detail: PracticeContestDetails;
};

function formatAmount(value?: string | null) {
  if (value == null) return "—";

  return `${formatPracticeDemoUsdt(value)} USDT`;
}

function formatDate(value?: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
  });
}

function SummaryMetric({
  label,
  value,
  positive = false,
}: {
  label: string;
  value: string | number;
  positive?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs font-semibold text-slate-500">
        {label}
      </p>

      <p
        className={`mt-2 break-words text-lg font-black ${
          positive ? "text-emerald-700" : "text-slate-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export function PracticeContestDetailsView({
  detail,
}: Props) {
  const contest = detail.contest;

  if (!contest) {
    return (
      <p className="text-sm text-slate-500">
        Contest details are unavailable.
      </p>
    );
  }

  const isHybrid =
    contest.winner_policy === "ACCURACY_HYBRID_V2";

  const isSettled = contest.status === "SETTLED";
  const isCancelled = contest.status === "CANCELLED";

  const entries = [...(detail.entries ?? [])].sort(
    (a, b) =>
      (a.settlement_rank ?? Number.MAX_SAFE_INTEGER) -
      (b.settlement_rank ?? Number.MAX_SAFE_INTEGER)
  );

  const outcomeLabels: Record<string, string> = {
    WINNERS_FOUND: "Winners found",
    NO_ELIGIBLE_WINNERS: "No eligible winners",
    INSUFFICIENT_PARTICIPANTS: "Insufficient participants",
  };

  const outcome = contest.settlement_outcome
    ? outcomeLabels[contest.settlement_outcome] ??
      contest.settlement_outcome
    : "—";

  return (
    <div className="space-y-5 text-sm">

      {/* Contest overview */}

      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4">

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
              {contest.instrument_code ?? "Practice contest"}
            </p>

            <p className="mt-2 font-semibold text-slate-900">
              {contest.question}
            </p>
          </div>

          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold">
            {contest.status}
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">

          <SummaryMetric
            label="Prize pool"
            value={formatAmount(contest.prize_pool_credits)}
            positive
          />

          <SummaryMetric
            label="Entry fee"
            value={formatAmount(contest.entry_credits)}
          />

          <SummaryMetric
            label="Participants"
            value={`${contest.player_count} / ${contest.player_capacity}`}
          />

        </div>

        <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">

          <div>
            <p className="text-slate-500">Entries open (IST)</p>
            <p className="mt-1 font-semibold">
              {formatDate(contest.opens_at)}
            </p>
          </div>

          <div>
            <p className="text-slate-500">Prediction locks (IST)</p>
            <p className="mt-1 font-semibold">
              {formatDate(contest.live_at)}
            </p>
          </div>

          <div>
            <p className="text-slate-500">Target time (IST)</p>
            <p className="mt-1 font-semibold">
              {formatDate(contest.closes_at)}
            </p>
          </div>

          <div>
            <p className="text-slate-500">Lifecycle mode</p>
            <p className="mt-1 font-semibold">
              {contest.lifecycle_mode ?? "—"}
            </p>
          </div>

        </div>
      </section>

      {/* Winner configuration */}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">

        <div className="flex items-center gap-3">

          <span className="grid size-10 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
            <ShieldCheck size={20} />
          </span>

          <div>
            <p className="font-black text-slate-900">
              Winner eligibility & prize rules
            </p>

            <p className="text-xs text-slate-500">
              {isHybrid
                ? "Accuracy Hybrid V2"
                : contest.winner_policy === "LEGACY_CLOSEST_V1"
                  ? "Legacy Closest V1"
                  : "Winner policy unavailable"}
            </p>
          </div>

        </div>

        {isHybrid && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">

            <SummaryMetric
              label="Minimum participants"
              value={contest.minimum_participants ?? "—"}
            />

            <SummaryMetric
              label="Error tolerance"
              value={
                contest.max_prediction_error_bps == null
                  ? "—"
                  : `±${(
                      contest.max_prediction_error_bps / 100
                    ).toFixed(2)}%`
              }
            />

            <SummaryMetric
              label="Maximum paid ranks"
              value={contest.max_paid_winners ?? "—"}
            />

          </div>
        )}

        {Array.isArray(contest.prize_distribution) &&
          contest.prize_distribution.length > 0 && (

          <div className="mt-4 overflow-x-auto">

            <p className="mb-3 text-xs font-bold text-slate-600">
              Configured prize distribution
            </p>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rank label</TableHead>
                  <TableHead>Rank range</TableHead>
                  <TableHead className="text-right">
                    Allocation
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {contest.prize_distribution.map((tier, index) => (
                  <TableRow key={index}>

                    <TableCell className="font-medium">
                      {tier.label}
                    </TableCell>

                    <TableCell>
                      {tier.startRank === tier.endRank
                        ? tier.startRank
                        : `${tier.startRank} - ${tier.endRank}`}
                    </TableCell>

                    <TableCell className="text-right font-bold text-emerald-700">
                      {tier.percent}%
                    </TableCell>

                  </TableRow>
                ))}
              </TableBody>
            </Table>

          </div>
        )}

      </section>

      {/* Settlement results */}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">

        <div className="flex items-center gap-3">

          <span className="grid size-10 place-items-center rounded-xl bg-amber-100 text-amber-700">
            <Trophy size={20} />
          </span>

          <div>
            <p className="font-black">
              Settlement results
            </p>

            <p className="text-xs text-slate-500">
              Verified market result and prize accounting
            </p>
          </div>

        </div>

        {isCancelled ? (

          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">

            <div className="flex items-center gap-2 font-bold">
              <CircleAlert size={18} />
              Contest cancelled
            </div>

            <p className="mt-2">
              {contest.cancelled_reason ?? outcome}
            </p>

            <p className="mt-2 text-xs">
              Cancelled at: {formatDate(contest.cancelled_at)}
            </p>

          </div>

        ) : isSettled ? (

          <div className="mt-4 space-y-4">

            <div className="grid gap-3 sm:grid-cols-2">

              <SummaryMetric
                label="Final market value"
                value={contest.settlement_value ?? "—"}
              />

              <SummaryMetric
                label="Settlement outcome"
                value={outcome}
              />

              <SummaryMetric
                label="Eligible players"
                value={contest.eligible_player_count ?? "—"}
              />

              <SummaryMetric
                label="Paid winners"
                value={contest.paid_winner_count ?? "—"}
                positive
              />

              <SummaryMetric
                label="Distributed prize"
                value={formatAmount(
                  contest.distributed_prize_credits
                )}
                positive
              />

              <SummaryMetric
                label="Unallocated prize"
                value={formatAmount(
                  contest.unallocated_prize_credits
                )}
              />

            </div>

            <div className="rounded-xl bg-slate-50 p-3 text-xs">

              <p className="font-bold text-slate-700">
                Settlement source
              </p>

              <p className="mt-1 text-slate-600">
                {contest.settlement_source ?? "—"}
              </p>

              <p className="mt-2 text-slate-500">
                Settled at: {formatDate(contest.settled_at)}
              </p>

            </div>

          </div>

        ) : (

          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-800">
            Settlement results will be available after
            the contest is finalized.
          </div>

        )}

      </section>

      {/* Participant results */}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">

        <div className="flex items-center gap-3">

          <span className="grid size-10 place-items-center rounded-xl bg-blue-100 text-blue-700">
            <Users size={20} />
          </span>

          <div>
            <p className="font-black">
              Participant results
            </p>

            <p className="text-xs text-slate-500">
              {entries.length} contest entries
            </p>
          </div>

        </div>

        {entries.length === 0 ? (

          <p className="py-8 text-center text-slate-500">
            No participant entries available.
          </p>

        ) : (

          <div className="mt-4 max-h-[420px] overflow-auto">

            <Table>

              <TableHeader>
                <TableRow>
                  <TableHead>Rank</TableHead>
                  <TableHead>Player</TableHead>
                  <TableHead>Prediction</TableHead>
                  <TableHead>Error (pts)</TableHead>
                  <TableHead>Eligible</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">
                    Reward (USDT)
                  </TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>

                {entries.map((entry) => (

                  <TableRow key={entry.id}>

                    <TableCell className="font-bold">
                      {entry.settlement_rank ?? "—"}
                    </TableCell>

                    <TableCell className="whitespace-nowrap">
                      {entry.mobile}
                    </TableCell>

                    <TableCell>
                      {entry.prediction_value ?? "—"}
                    </TableCell>

                    <TableCell>
                      {entry.prediction_error ?? "—"}
                    </TableCell>

                    <TableCell>

                      {entry.winner_eligible === true ? (

                        <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold text-emerald-700">
                          Yes
                        </span>

                      ) : entry.winner_eligible === false ? (

                        <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-bold text-rose-700">
                          No
                        </span>

                      ) : "—"}

                    </TableCell>

                    <TableCell>

                      <span
                        className={`rounded-full px-2 py-1 text-xs font-bold ${
                          entry.status === "WON"
                            ? "bg-emerald-100 text-emerald-700"
                            : entry.status === "LOST"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {entry.status}
                      </span>

                    </TableCell>

                    <TableCell className="whitespace-nowrap text-right font-bold">
                      {isSettled
                        ? formatPracticeDemoUsdt(entry.reward_credits)
                        : "—"}
                    </TableCell>

                  </TableRow>

                ))}

              </TableBody>
            </Table>

          </div>

        )}

      </section>

      <div className="flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">

        <span className="flex items-center gap-2">
          <Target size={15} />
          Lifecycle events: {detail.timeline?.length ?? 0}
        </span>

        <span className="flex items-center gap-2">
          <Wallet size={15} />
          Practice · Demo USDT
        </span>

      </div>

    </div>
  );
}