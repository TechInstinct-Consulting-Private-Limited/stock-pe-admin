import type {
  PracticeContest,
  PracticePrizeTier,
  PracticeWinnerConfiguration,
  PracticeWinnerPayload,
} from "./practice-contest.api";

export function defaultWinnerConfiguration():
  PracticeWinnerConfiguration {
  return {
    winnerPolicy: "ACCURACY_HYBRID_V2",
    minimumParticipants: "2",
    maxPredictionErrorBps: "10",
    maxPaidWinners: "100",

    prizeDistribution: [
      {
        label: "1st Place",
        startRank: 1,
        endRank: 1,
        percent: 40,
      },
      {
        label: "2nd Place",
        startRank: 2,
        endRank: 2,
        percent: 20,
      },
      {
        label: "3rd Place",
        startRank: 3,
        endRank: 3,
        percent: 15,
      },
      {
        label: "Ranks 4-5",
        startRank: 4,
        endRank: 5,
        percent: 10,
      },
      {
        label: "Ranks 6-10",
        startRank: 6,
        endRank: 10,
        percent: 8,
      },
      {
        label: "Ranks 11-50",
        startRank: 11,
        endRank: 50,
        percent: 5,
      },
      {
        label: "Ranks 51-100",
        startRank: 51,
        endRank: 100,
        percent: 2,
      },
    ],
  };
}

export function winnerConfigurationFromContest(
  contest: PracticeContest
): PracticeWinnerConfiguration {
  if (
    contest.winner_policy !== "LEGACY_CLOSEST_V1" &&
    contest.winner_policy !== "ACCURACY_HYBRID_V2"
  ) {
    throw new Error(
      "Contest winner configuration is unavailable."
    );
  }

  return {
    winnerPolicy: contest.winner_policy,

    minimumParticipants:
      contest.minimum_participants == null
        ? null
        : String(contest.minimum_participants),

    maxPredictionErrorBps:
      contest.max_prediction_error_bps == null
        ? null
        : String(contest.max_prediction_error_bps),

    maxPaidWinners:
      contest.max_paid_winners == null
        ? null
        : String(contest.max_paid_winners),

    prizeDistribution:
      contest.prize_distribution?.map(
        (tier) => ({ ...tier })
      ),
  };
}

function positiveInteger(
  value: string | number | null | undefined,
  label: string,
  min: number,
  max: number
): number {
  if (!/^[1-9]\d*$/.test(String(value))) {
    throw new Error(
      `${label} must be a positive integer.`
    );
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < min ||
    parsed > max
  ) {
    throw new Error(
      `${label} must be between ${min} and ${max}.`
    );
  }

  return parsed;
}

export function validatePrizeDistribution(
  distribution: PracticePrizeTier[] | undefined,
  maxPaidRanks: number
): PracticePrizeTier[] {
  if (
    !Array.isArray(distribution) ||
    distribution.length === 0 ||
    distribution.length > 100
  ) {
    throw new Error(
      "Configure between 1 and 100 prize tiers."
    );
  }

  let expectedRank = 1;
  let totalBps = 0;

  const normalized = distribution.map((tier) => {
    const label = tier.label.trim();

    if (!label) {
      throw new Error(
        "Every prize tier requires a label."
      );
    }

    if (
      !Number.isInteger(tier.startRank) ||
      !Number.isInteger(tier.endRank) ||
      tier.startRank !== expectedRank ||
      tier.endRank < tier.startRank ||
      tier.endRank > maxPaidRanks
    ) {
      throw new Error(
        "Prize ranks must be consecutive, without gaps or overlaps."
      );
    }

    const bps = Math.round(tier.percent * 100);

    if (
      !Number.isFinite(tier.percent) ||
      bps <= 0 ||
      bps > 10000 ||
      Math.abs(tier.percent * 100 - bps) > 0.000001
    ) {
      throw new Error(
        "Prize percentages must be positive with up to two decimal places."
      );
    }

    totalBps += bps;
    expectedRank = tier.endRank + 1;

    return {
      ...tier,
      label,
      percent: bps / 100,
    };
  });

  if (expectedRank - 1 !== maxPaidRanks) {
    throw new Error(
      `Prize distribution must cover ranks 1 to ${maxPaidRanks}.`
    );
  }

  if (totalBps !== 10000) {
    throw new Error(
      "Total prize distribution must equal 100%."
    );
  }

  return normalized;
}

export function buildWinnerPayload(
  configuration: PracticeWinnerConfiguration,
  playerCapacity: string | number
): PracticeWinnerPayload {
  const capacity = positiveInteger(
    playerCapacity,
    "Player capacity",
    1,
    2147483647
  );

  if (
    configuration.winnerPolicy ===
    "LEGACY_CLOSEST_V1"
  ) {
    return {
      winnerPolicy: "LEGACY_CLOSEST_V1",
      minimumParticipants: null,
      maxPredictionErrorBps: null,
      maxPaidWinners: null,
      prizeDistribution:
        configuration.prizeDistribution,
    };
  }

  if (
    configuration.winnerPolicy !==
    "ACCURACY_HYBRID_V2"
  ) {
    throw new Error("Invalid winner policy.");
  }

  const minimumParticipants = positiveInteger(
    configuration.minimumParticipants,
    "Minimum participants",
    2,
    capacity
  );

  const maxPredictionErrorBps = positiveInteger(
    configuration.maxPredictionErrorBps,
    "Prediction error tolerance",
    1,
    10000
  );

  const maxPaidWinners = positiveInteger(
    configuration.maxPaidWinners,
    "Maximum paid ranks",
    2,
    capacity
  );

  const prizeDistribution =
    validatePrizeDistribution(
      configuration.prizeDistribution,
      maxPaidWinners
    );

  return {
    winnerPolicy: "ACCURACY_HYBRID_V2",
    minimumParticipants,
    maxPredictionErrorBps,
    maxPaidWinners,
    prizeDistribution,
  };
}

export type PracticeContestPreset =
  | "BEGINNER"
  | "STANDARD"
  | "ADVANCED";

export function getPracticeContestPreset(
  preset: PracticeContestPreset
) {
  const settings = {
    BEGINNER: {
      entryCredits: "1",
      prizePoolCredits: "10",
      playerCapacity: "10",
      tiers: [
        [1, 1, 40],
        [2, 2, 20],
        [3, 3, 15],
        [4, 5, 15],
        [6, 10, 10],
      ],
    },
    STANDARD: {
      entryCredits: "5",
      prizePoolCredits: "100",
      playerCapacity: "50",
      tiers: [
        [1, 1, 40],
        [2, 2, 20],
        [3, 3, 15],
        [4, 5, 10],
        [6, 10, 8],
        [11, 50, 7],
      ],
    },
    ADVANCED: {
      entryCredits: "10",
      prizePoolCredits: "500",
      playerCapacity: "100",
      tiers: [
        [1, 1, 40],
        [2, 2, 20],
        [3, 3, 15],
        [4, 5, 10],
        [6, 10, 8],
        [11, 50, 5],
        [51, 100, 2],
      ],
    },
  }[preset];

  const winnerConfiguration: PracticeWinnerConfiguration = {
    winnerPolicy: "ACCURACY_HYBRID_V2",
    minimumParticipants: "2",
    maxPredictionErrorBps: "10",
    maxPaidWinners: settings.playerCapacity,

    prizeDistribution: settings.tiers.map(
      ([startRank, endRank, percent]) => ({
        label:
          startRank === endRank
            ? `Rank ${startRank}`
            : `Ranks ${startRank}-${endRank}`,
        startRank,
        endRank,
        percent,
      })
    ),
  };

  buildWinnerPayload(
    winnerConfiguration,
    settings.playerCapacity
  );

  return {
    entryCredits: settings.entryCredits,
    prizePoolCredits: settings.prizePoolCredits,
    playerCapacity: settings.playerCapacity,
    winnerConfiguration,
  };
}