import { WEEKDAY_LABELS, type ChallengeStatus } from "./constants";
import { addDays, daysBetween, weekdayOf } from "./dates";
import type {
  ActivityTotalsDTO,
  ChallengeActivityDTO,
  ChallengeProgressDTO,
  ChallengeSummaryDTO,
} from "./types";

// Every challenge figure is worked out here, from the day-by-day records, so
// pages, API routes and the summary kept at the end can never disagree.
// Activities are never added together: each has its own unit and result.

type Dated = {
  status: ChallengeStatus;
  startDate: string;
  endDate?: string;
  endedOn?: string;
};

/** A challenge whose end date has passed counts as completed on that date. */
export function effectiveStatus(challenge: Dated, today: string): ChallengeStatus {
  if (challenge.status === "active" && challenge.endDate && challenge.endDate < today) {
    return "completed";
  }
  return challenge.status;
}

export function effectiveEndedOn(challenge: Dated, today: string): string | undefined {
  if (challenge.status !== "active") return challenge.endedOn;
  return effectiveStatus(challenge, today) === "completed" ? challenge.endDate : undefined;
}

/**
 * The last day that counts so far: today while active, the day it ended
 * otherwise. It can be before the start, when nothing counts yet.
 */
export function countedThrough(challenge: Dated, today: string): string {
  const endedOn = effectiveEndedOn(challenge, today);
  let last = endedOn ?? today;
  if (challenge.endDate && challenge.endDate < last) last = challenge.endDate;
  return last;
}

/** Whether progress can be recorded for this day. */
export function canRecordOn(
  challenge: Dated,
  activity: Pick<ChallengeActivityDTO, "weekdays">,
  date: string,
  today: string,
): boolean {
  return (
    date >= challenge.startDate &&
    date <= countedThrough(challenge, today) &&
    activity.weekdays.includes(weekdayOf(date))
  );
}

/** Scheduled days from `from` to `through`, both included. */
export function scheduledDates(weekdays: number[], from: string, through: string): string[] {
  const dates: string[] = [];
  for (let date = from; date <= through; date = addDays(date, 1)) {
    if (weekdays.includes(weekdayOf(date))) dates.push(date);
  }
  return dates;
}

export function countScheduledDays(weekdays: number[], from: string, through: string): number {
  const total = daysBetween(from, through) + 1;
  if (total <= 0) return 0;
  const fullWeeks = Math.floor(total / 7);
  let count = fullWeeks * weekdays.length;
  // The remaining days, fewer than a week.
  for (let i = fullWeeks * 7; i < total; i++) {
    if (weekdays.includes(weekdayOf(addDays(from, i)))) count++;
  }
  return count;
}

/** Day "n of total" for display. Total is absent with no end date. */
export function challengeDay(
  challenge: Dated,
  today: string,
): { day: number; total?: number } {
  const total = challenge.endDate
    ? daysBetween(challenge.startDate, challenge.endDate) + 1
    : undefined;
  const through = countedThrough(challenge, today);
  const day = Math.max(0, daysBetween(challenge.startDate, through) + 1);
  return { day: total ? Math.min(day, total) : day, total };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/** One activity's figures from its records, counting days up to `through`. */
export function activityTotals(
  activity: ChallengeActivityDTO,
  entries: ChallengeProgressDTO[],
  startDate: string,
  through: string,
): ActivityTotalsDTO {
  const own = entries.filter(
    (entry) =>
      entry.activityId === activity.id && entry.date >= startDate && entry.date <= through,
  );
  const scheduledDays = countScheduledDays(activity.weekdays, startDate, through);
  const completedDays = own.filter((entry) => entry.completed === true).length;
  const notCompletedDays = own.filter((entry) => entry.completed === false).length;
  const actualTotal = round(own.reduce((sum, entry) => sum + (entry.value ?? 0), 0));

  let targetTotal: number | undefined;
  if (activity.trackingType === "dailyNumerical" && activity.target !== undefined) {
    targetTotal = round(activity.target * scheduledDays);
  } else if (activity.trackingType === "cumulative") {
    targetTotal = activity.target;
  }

  return {
    activityId: activity.id,
    name: activity.name,
    trackingType: activity.trackingType,
    unit: activity.unit,
    target: activity.target,
    weekdays: activity.weekdays,
    scheduledDays,
    recordedDays: own.length,
    completedDays,
    notCompletedDays,
    actualTotal,
    targetTotal,
  };
}

export type ActivityResult = {
  /** Actual against target, not capped at 100. Null when there is no target yet. */
  percent: number | null;
  /** Done days out of recorded days. Null with nothing recorded. */
  completionRate: number | null;
  /** Recorded days out of scheduled days. Null with nothing scheduled yet. */
  coverage: number | null;
};

export function activityResult(totals: ActivityTotalsDTO): ActivityResult {
  const percent =
    totals.trackingType !== "completionBased" && totals.targetTotal
      ? (totals.actualTotal / totals.targetTotal) * 100
      : null;
  const completionRate =
    totals.trackingType === "completionBased" && totals.recordedDays > 0
      ? (totals.completedDays / totals.recordedDays) * 100
      : null;
  const coverage =
    totals.scheduledDays > 0 ? (totals.recordedDays / totals.scheduledDays) * 100 : null;
  return { percent, completionRate, coverage };
}

/** The headline figure: percent of target, or completion rate for done-or-not. */
export function headlinePercent(totals: ActivityTotalsDTO): number | null {
  const result = activityResult(totals);
  return totals.trackingType === "completionBased" ? result.completionRate : result.percent;
}

export function formatPercent(value: number | null): string {
  return value === null ? "N/A" : `${Math.round(value)}%`;
}

type SummarySource = Dated & {
  name: string;
  category: string;
  activities: ChallengeActivityDTO[];
};

/** What is kept when a challenge ends, and recalculated after every later edit. */
export function buildSummary(
  challenge: SummarySource,
  entries: ChallengeProgressDTO[],
  status: ChallengeStatus,
  endedOn: string,
): ChallengeSummaryDTO {
  const through =
    challenge.endDate && challenge.endDate < endedOn ? challenge.endDate : endedOn;
  const counted = entries.filter(
    (entry) => entry.date >= challenge.startDate && entry.date <= through,
  );
  return {
    name: challenge.name,
    category: challenge.category,
    status,
    startDate: challenge.startDate,
    endDate: challenge.endDate,
    endedOn,
    recordedDays: new Set(counted.map((entry) => entry.date)).size,
    activities: challenge.activities.map((activity) =>
      activityTotals(activity, counted, challenge.startDate, through),
    ),
  };
}

/**
 * Each activity's figures now. An ended challenge has a kept summary, which
 * is recalculated after every edit and outlives the daily records.
 */
export function currentTotals(
  challenge: Dated & {
    activities: ChallengeActivityDTO[];
    summary?: ChallengeSummaryDTO;
  },
  entries: ChallengeProgressDTO[],
  today: string,
): ActivityTotalsDTO[] {
  if (challenge.summary) return challenge.summary.activities;
  const through = countedThrough(challenge, today);
  return challenge.activities.map((activity) =>
    activityTotals(activity, entries, challenge.startDate, through),
  );
}

export type DayPoint = {
  date: string;
  /** Undefined when the day was not recorded. */
  value?: number;
  completed?: boolean;
  target?: number;
  /** For total targets: everything recorded up to and including this day. */
  runningTotal: number;
};

/** One point per scheduled day, for the charts and the day-by-day list. */
export function dailySeries(
  activity: ChallengeActivityDTO,
  entries: ChallengeProgressDTO[],
  startDate: string,
  through: string,
): DayPoint[] {
  const byDate = new Map(
    entries
      .filter((entry) => entry.activityId === activity.id)
      .map((entry) => [entry.date, entry]),
  );
  let runningTotal = 0;
  return scheduledDates(activity.weekdays, startDate, through).map((date) => {
    const entry = byDate.get(date);
    runningTotal = round(runningTotal + (entry?.value ?? 0));
    return {
      date,
      value: entry?.value,
      completed: entry?.completed,
      target: activity.trackingType === "dailyNumerical" ? activity.target : undefined,
      runningTotal,
    };
  });
}

/** "Every day", or the chosen days such as "Mon, Wed, Fri". */
export function scheduleLabel(weekdays: number[]): string {
  if (weekdays.length === 7) return "Every day";
  return [...weekdays].sort((a, b) => a - b).map((day) => WEEKDAY_LABELS[day]).join(", ");
}
