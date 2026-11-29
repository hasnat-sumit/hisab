import assert from "node:assert/strict";
import { test } from "node:test";

import {
  activityResult,
  activityTotals,
  buildSummary,
  canRecordOn,
  challengeDay,
  countScheduledDays,
  countedThrough,
  currentTotals,
  dailySeries,
  effectiveStatus,
  scheduledDates,
} from "./challenges";
import type { ChallengeActivityDTO, ChallengeProgressDTO } from "./types";
import { challengeFormSchema, challengeProgressSchema, challengeSchema } from "./validators";

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

const pushUps: ChallengeActivityDTO = {
  id: "a1",
  name: "Push-ups",
  trackingType: "dailyNumerical",
  unit: "push-ups",
  target: 30,
  weekdays: EVERY_DAY,
};
const noSugar: ChallengeActivityDTO = {
  id: "a2",
  name: "No sugar",
  trackingType: "completionBased",
  weekdays: EVERY_DAY,
};
const pages: ChallengeActivityDTO = {
  id: "a3",
  name: "Reading",
  trackingType: "cumulative",
  unit: "pages",
  target: 1000,
  weekdays: EVERY_DAY,
};

const entry = (
  activityId: string,
  date: string,
  record: { value?: number; completed?: boolean },
): ChallengeProgressDTO => ({ activityId, date, ...record });

test("doing more than the daily target shows more than 100%", () => {
  const totals = activityTotals(
    pushUps,
    [entry("a1", "2026-11-01", { value: 40 })],
    "2026-11-01",
    "2026-11-01",
  );
  assert.equal(totals.targetTotal, 30, "the target is not raised");
  assert.equal(Math.round(activityResult(totals).percent!), 133);
});

test("a daily target counts every scheduled day so far, recorded or not", () => {
  const totals = activityTotals(
    pushUps,
    [entry("a1", "2026-11-01", { value: 30 }), entry("a1", "2026-11-02", { value: 0 })],
    "2026-11-01",
    "2026-11-04",
  );
  assert.equal(totals.scheduledDays, 4);
  assert.equal(totals.recordedDays, 2, "a recorded 0 is a record");
  assert.equal(totals.targetTotal, 120);
  const result = activityResult(totals);
  assert.equal(result.percent, 25);
  assert.equal(result.coverage, 50);
});

test("done-or-not tells done, not done and unrecorded days apart", () => {
  const totals = activityTotals(
    noSugar,
    [
      entry("a2", "2026-11-01", { completed: true }),
      entry("a2", "2026-11-02", { completed: true }),
      entry("a2", "2026-11-03", { completed: false }),
    ],
    "2026-11-01",
    "2026-11-06",
  );
  assert.equal(totals.completedDays, 2);
  assert.equal(totals.notCompletedDays, 1);
  const result = activityResult(totals);
  assert.equal(Math.round(result.completionRate!), 67, "done ÷ recorded days");
  assert.equal(result.coverage, 50, "recorded ÷ scheduled days");
  assert.equal(result.percent, null);
});

test("with nothing recorded, the completion rate is N/A", () => {
  const totals = activityTotals(noSugar, [], "2026-11-01", "2026-11-03");
  assert.equal(activityResult(totals).completionRate, null);
  assert.equal(activityResult(totals).coverage, 0);
});

test("a total target adds up the days against one target", () => {
  const entries = [
    entry("a3", "2026-11-01", { value: 300 }),
    entry("a3", "2026-11-03", { value: 900 }),
  ];
  const totals = activityTotals(pages, entries, "2026-11-01", "2026-11-03");
  assert.equal(totals.actualTotal, 1200);
  assert.equal(totals.targetTotal, 1000);
  assert.equal(activityResult(totals).percent, 120);
  const series = dailySeries(pages, entries, "2026-11-01", "2026-11-03");
  assert.deepEqual(
    series.map((point) => point.runningTotal),
    [300, 300, 1200],
  );
  assert.equal(series[1].value, undefined, "the unrecorded day stays unrecorded");
});

test("chosen weekdays decide which days are scheduled", () => {
  // 2026-11-02 is a Monday.
  const monWedFri = [1, 3, 5];
  assert.deepEqual(scheduledDates(monWedFri, "2026-11-02", "2026-11-08"), [
    "2026-11-02",
    "2026-11-04",
    "2026-11-06",
  ]);
  assert.equal(countScheduledDays(monWedFri, "2026-11-02", "2026-11-29"), 12);
  assert.equal(countScheduledDays(monWedFri, "2026-11-02", "2026-11-01"), 0);
  assert.equal(
    countScheduledDays(monWedFri, "2026-11-02", "2026-12-24"),
    scheduledDates(monWedFri, "2026-11-02", "2026-12-24").length,
  );
});

test("a challenge past its end date counts as completed", () => {
  const challenge = { status: "active" as const, startDate: "2026-11-01", endDate: "2026-11-10" };
  assert.equal(effectiveStatus(challenge, "2026-11-10"), "active", "the end date is included");
  assert.equal(effectiveStatus(challenge, "2026-11-11"), "completed");
  assert.equal(countedThrough(challenge, "2026-11-20"), "2026-11-10");
  assert.deepEqual(challengeDay(challenge, "2026-11-05"), { day: 5, total: 10 });
  const openEnded = { status: "active" as const, startDate: "2026-11-01" };
  assert.equal(effectiveStatus(openEnded, "2030-01-01"), "active");
  assert.deepEqual(challengeDay(openEnded, "2026-11-05"), { day: 5, total: undefined });
});

test("progress can be recorded from the start until today, on scheduled days", () => {
  const challenge = { status: "active" as const, startDate: "2026-11-02", endDate: "2026-11-30" };
  const monday = { weekdays: [1] };
  assert.ok(canRecordOn(challenge, monday, "2026-11-02", "2026-11-10"));
  assert.ok(!canRecordOn(challenge, monday, "2026-11-03", "2026-11-10"), "not scheduled");
  assert.ok(!canRecordOn(challenge, monday, "2026-11-16", "2026-11-10"), "in the future");
  assert.ok(!canRecordOn(challenge, monday, "2026-10-26", "2026-11-10"), "before the start");
  const abandoned = { ...challenge, status: "abandoned" as const, endedOn: "2026-11-05" };
  assert.ok(!canRecordOn(abandoned, monday, "2026-11-09", "2026-11-10"), "after it ended");
});

test("the kept summary has each activity's own result and outlives the records", () => {
  const challenge = {
    name: "Fit November",
    category: "Fitness",
    status: "active" as const,
    startDate: "2026-11-01",
    endDate: "2026-11-30",
    activities: [pushUps, noSugar],
  };
  const entries = [
    entry("a1", "2026-11-01", { value: 30 }),
    entry("a2", "2026-11-01", { completed: true }),
    entry("a1", "2026-11-03", { value: 45 }),
    entry("a1", "2026-11-09", { value: 99 }),
  ];
  const summary = buildSummary(challenge, entries, "abandoned", "2026-11-05");
  assert.equal(summary.recordedDays, 2, "days with any record, up to the end");
  const [push, sugar] = summary.activities;
  assert.equal(push.actualTotal, 75, "a record after it ended is left out");
  assert.equal(push.targetTotal, 150);
  assert.equal(sugar.completedDays, 1);

  const afterHistoryDeleted = currentTotals(
    { ...challenge, status: "abandoned", endedOn: "2026-11-05", summary },
    [],
    "2026-12-01",
  );
  assert.equal(afterHistoryDeleted[0].actualTotal, 75);
});

const baseChallenge = {
  name: "Read more",
  category: "Reading",
  startDate: "2026-11-01",
  activities: [
    { name: "Pages", trackingType: "cumulative", unit: "pages", target: "1000", weekdays: EVERY_DAY },
  ],
};

test("a challenge can end on a date, after some days, or never", () => {
  const byDays = challengeSchema.parse({ ...baseChallenge, endMode: "days", days: "30" });
  assert.equal(byDays.endDate, "2026-11-30", "the start day is day 1");
  assert.equal(challengeSchema.parse(byDays).endDate, "2026-11-30", "it can be sent again");

  const open = challengeSchema.parse({ ...baseChallenge, endMode: "none", endDate: "2026-12-01" });
  assert.equal(open.endDate, undefined);

  assert.equal(
    challengeSchema.safeParse({ ...baseChallenge, endMode: "date", endDate: "2026-10-01" }).success,
    false,
  );
});

test("targets must be above zero, except for done-or-not", () => {
  const zero = challengeSchema.safeParse({
    ...baseChallenge,
    endMode: "none",
    activities: [{ ...baseChallenge.activities[0], target: "0" }],
  });
  assert.equal(zero.success, false);

  const habit = challengeSchema.parse({
    ...baseChallenge,
    endMode: "none",
    activities: [{ name: "No sugar", trackingType: "completionBased", target: "5", unit: "x", weekdays: [3, 1, 1] }],
  });
  assert.equal(habit.activities[0].target, undefined);
  assert.equal(habit.activities[0].unit, undefined);
  assert.deepEqual(habit.activities[0].weekdays, [1, 3]);
});

test("an empty value clears a record, while 0 is kept", () => {
  const parsed = challengeProgressSchema.parse({
    date: "2026-11-01",
    entries: [
      { activityId: "a".repeat(24), value: "" },
      { activityId: "b".repeat(24), value: "0" },
    ],
  });
  assert.equal(parsed.entries[0].value, undefined);
  assert.equal(parsed.entries[1].value, 0);
});

test("the popup takes a daily target and unit, and works out the end the same way", () => {
  const form = challengeFormSchema.parse({
    name: "Push-ups",
    category: "Fitness",
    startDate: "2026-11-29",
    endMode: "days",
    days: "30",
    target: "30",
    unit: "push-ups",
  });
  assert.equal(form.endDate, "2026-12-28");
  assert.equal(form.target, 30);
  assert.equal(
    challengeFormSchema.safeParse({ ...form, endMode: "date", target: "0" }).success,
    false,
    "a zero target is refused",
  );
});
