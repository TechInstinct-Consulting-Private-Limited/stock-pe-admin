"use client";

import { Plus, Trash2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import type {
  PracticePrizeTier,
  PracticeWinnerConfiguration,
} from "./practice-contest.api";

import { buildWinnerPayload } from "./winner-configuration";

type Props = {
  value: PracticeWinnerConfiguration;
  playerCapacity: string | number;
  onChange: (
    value: PracticeWinnerConfiguration
  ) => void;
  disabled?: boolean;
  embedded?: boolean;
};

export function WinnerConfigurationFields({
  value,
  playerCapacity,
  onChange,
  disabled = false,
  embedded = false,
}: Props) {
  const tiers = value.prizeDistribution ?? [];

  const totalBps = tiers.reduce(
    (sum, tier) =>
      sum + Math.round(tier.percent * 100),
    0
  );

  const totalPercent = totalBps / 100;

  const updateTier = (
    index: number,
    patch: Partial<PracticePrizeTier>
  ) => {
    onChange({
      ...value,
      prizeDistribution: tiers.map((tier, i) =>
        i === index
          ? { ...tier, ...patch }
          : tier
      ),
    });
  };

  const addTier = () => {
    const nextRank =
      (tiers[tiers.length - 1]?.endRank ?? 0) + 1;

    onChange({
      ...value,
      prizeDistribution: [
        ...tiers,
        {
          label: `Rank ${nextRank}`,
          startRank: nextRank,
          endRank: nextRank,
          percent: 0,
        },
      ],
    });
  };

  const removeTier = (index: number) => {
    onChange({
      ...value,
      prizeDistribution: tiers.filter(
        (_, i) => i !== index
      ),
    });
  };

  let validationError = "";

  try {
    buildWinnerPayload(value, playerCapacity);
  } catch (error) {
    validationError =
      error instanceof Error
        ? error.message
        : "Invalid winner configuration.";
  }

  if (
    value.winnerPolicy === "LEGACY_CLOSEST_V1"
  ) {
    return (
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-sm font-bold text-slate-800">
          Legacy winner policy
        </p>

        <p className="mt-1 text-xs text-slate-600">
          This contest retains its original
          closest-prediction settlement rules.
        </p>
      </section>
    );
  }

  return (
      <section
        className={
          embedded
            ? "space-y-4"
            : "space-y-4 rounded-2xl border border-slate-200 bg-white p-4"
        }
      >

    {!embedded && (
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700">
          <ShieldCheck size={20} />
        </span>

        <div>
          <h3 className="font-bold text-slate-900">
            Winner Eligibility &amp; Prize Rules
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            Accuracy Hybrid V2
          </p>
        </div>
      </div>
    )}

      {disabled && (
        <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
          Published winner rules are locked.
        </p>
      )}

      <fieldset
        disabled={disabled}
        className="space-y-4"
      >
        <div className="grid gap-3 sm:grid-cols-3">

          <label className="text-sm font-semibold">
            Minimum participants

            <Input
              className="mt-1.5"
              type="number"
              min="2"
              max={Number(playerCapacity)}
              value={value.minimumParticipants ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  minimumParticipants:
                    event.target.value,
                })
              }
              required
            />
          </label>

          <label className="text-sm font-semibold">
            Error tolerance (bps)

            <Input
              className="mt-1.5"
              type="number"
              min="1"
              max="10000"
              value={value.maxPredictionErrorBps ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  maxPredictionErrorBps:
                    event.target.value,
                })
              }
              required
            />

            <span className="mt-1 block text-xs text-slate-500">
              ±{(
                Number(value.maxPredictionErrorBps) / 100
              ).toFixed(2)}%
            </span>
          </label>

          <label className="text-sm font-semibold">
            Maximum paid ranks

            <Input
              className="mt-1.5"
              type="number"
              min="2"
              max={Number(playerCapacity)}
              value={value.maxPaidWinners ?? ""}
              onChange={(event) =>
                onChange({
                  ...value,
                  maxPaidWinners:
                    event.target.value,
                })
              }
              required
            />
          </label>
        </div>

        <div className="border-t border-slate-100 pt-4">

          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-bold">
              Rank-wise prize distribution
            </h4>

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled || tiers.length >= 100}
              onClick={addTier}
            >
              <Plus size={14} />
              Add tier
            </Button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="p-2">Label</th>
                  <th className="p-2">From</th>
                  <th className="p-2">To</th>
                  <th className="p-2">Prize %</th>
                  <th className="p-2"></th>
                </tr>
              </thead>

              <tbody>
                {tiers.map((tier, index) => (
                  <tr key={index}>
                    <td className="p-1">
                      <Input
                        aria-label={`Tier ${index + 1} label`}
                        value={tier.label}
                        onChange={(event) =>
                          updateTier(index, {
                            label: event.target.value,
                          })
                        }
                        required
                      />
                    </td>

                    <td className="w-20 p-1">
                      <Input
                        aria-label={`Tier ${index + 1} start rank`}
                        type="number"
                        min="1"
                        value={tier.startRank}
                        onChange={(event) =>
                          updateTier(index, {
                            startRank: Number(
                              event.target.value
                            ),
                          })
                        }
                        required
                      />
                    </td>

                    <td className="w-20 p-1">
                      <Input
                        aria-label={`Tier ${index + 1} end rank`}
                        type="number"
                        min="1"
                        value={tier.endRank}
                        onChange={(event) =>
                          updateTier(index, {
                            endRank: Number(
                              event.target.value
                            ),
                          })
                        }
                        required
                      />
                    </td>

                    <td className="w-24 p-1">
                      <Input
                        aria-label={`Tier ${index + 1} percentage`}
                        type="number"
                        min="0.01"
                        max="100"
                        step="0.01"
                        value={tier.percent}
                        onChange={(event) =>
                          updateTier(index, {
                            percent: Number(
                              event.target.value
                            ),
                          })
                        }
                        required
                      />
                    </td>

                    <td className="p-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Remove tier ${index + 1}`}
                        disabled={
                          disabled ||
                          tiers.length <= 1
                        }
                        onClick={() =>
                          removeTier(index)
                        }
                      >
                        <Trash2
                          size={15}
                          className="text-rose-600"
                        />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex justify-between rounded-lg bg-slate-50 p-3 text-sm font-bold">
            <span>Total allocation</span>

            <span
              className={
                totalBps === 10000
                  ? "text-emerald-700"
                  : "text-rose-600"
              }
            >
              {totalPercent.toFixed(2)}%
            </span>
          </div>

          <p className="mt-2 text-xs text-slate-500">
            Each percentage applies to the entire
            rank range, not to every individual rank.
          </p>
        </div>
      </fieldset>

      {validationError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
        >
          {validationError}
        </div>
      )}

      <div className="space-y-1 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
        <p className="mb-2 font-bold">
          Automatic settlement rules
        </p>

        <p>Insufficient participants: Cancel and refund.</p>

        <p>No eligible predictions: No rewards.</p>

        <p>Single eligible winner: Original Rank 1 reward.</p>

        <p>Multiple eligible winners: Full pool redistribution.</p>

        <p>Equal prediction errors: Shared rank rewards.</p>
      </div>

    </section>
  );
}