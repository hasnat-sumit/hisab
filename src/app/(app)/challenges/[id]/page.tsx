import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ActivityChartLoader } from "@/components/challenges/activity-chart-loader";
import { ActivityProgress, StatusBadge } from "@/components/challenges/activity-progress";
import { ChallengeActions, DayHistory } from "@/components/challenges/challenge-actions";
import { ModuleOff } from "@/components/module-off";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { Card } from "@/components/ui/card";
import {
  challengeDay,
  countedThrough,
  currentTotals,
  dailySeries,
  scheduledDates,
} from "@/lib/challenges";
import { getChallengeDetail, getChallenges } from "@/lib/data/challenges";
import { getSettings } from "@/lib/data/settings";
import { formatDate, today } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Challenge" };

export default function ChallengePage({ params }: PageProps<"/challenges/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ChallengeContent params={params} />
    </Suspense>
  );
}

const STATUS_WORDS = { completed: "Completed", abandoned: "Abandoned" } as const;

async function ChallengeContent({ params }: { params: PageProps<"/challenges/[id]">["params"] }) {
  const user = await requireUser();
  const { id } = await params;
  const [settings, detail, list] = await Promise.all([
    getSettings(user.id),
    getChallengeDetail(user.id, id),
    getChallenges(user.id),
  ]);
  if (!settings.modules.challenges) {
    return (
      <div className="space-y-6">
        <PageHeader title="Challenges" />
        <ModuleOff name="Challenges" />
      </div>
    );
  }
  if (!detail) notFound();

  const { challenge, entries, attempts } = detail;
  const now = today();
  const through = countedThrough(challenge, now);
  const totals = currentTotals(challenge, entries, now);
  const { day, total } = challengeDay(challenge, now);
  const categories = [...new Set(list.challenges.map((c) => c.category))].sort();
  const days = [
    ...new Set(
      challenge.activities.flatMap((activity) =>
        scheduledDates(activity.weekdays, challenge.startDate, through),
      ),
    ),
  ]
    .sort()
    .reverse();

  const dates =
    challenge.endDate
      ? `${formatDate(challenge.startDate)} – ${formatDate(challenge.endDate)}`
      : `From ${formatDate(challenge.startDate)}, no end date`;

  return (
    <div className="space-y-6">
      <Link
        href="/challenges"
        className="inline-flex min-h-10 items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Challenges
      </Link>

      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <h1 className="min-w-0 text-xl font-semibold tracking-tight wrap-anywhere md:text-2xl">
            {challenge.name}
          </h1>
          <StatusBadge status={challenge.status} />
        </div>
        <p className="text-sm text-muted-foreground wrap-anywhere">
          {challenge.category} · {dates}
        </p>
        <p className="text-sm">
          {challenge.status === "active"
            ? challenge.startDate > now
              ? `Starts on ${formatDate(challenge.startDate)}`
              : total
                ? `Day ${day} of ${total}`
                : `Day ${day}`
            : `${STATUS_WORDS[challenge.status]} on ${formatDate(challenge.endedOn ?? through)}`}
        </p>
        {challenge.description && (
          <p className="text-sm text-muted-foreground wrap-anywhere">{challenge.description}</p>
        )}
      </div>

      <ChallengeActions challenge={challenge} entries={entries} categories={categories} />

      {challenge.historyDeleted && (
        <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
          The daily history was deleted. The summary of each activity below is what is kept.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {totals.map((activityTotals) => {
          const activity = challenge.activities.find((a) => a.id === activityTotals.activityId);
          return (
            <Card key={activityTotals.activityId} className="gap-4 p-4">
              <ActivityProgress totals={activityTotals} showName={totals.length > 1} />
              {activity && !challenge.historyDeleted && (
                <ActivityChartLoader
                  activity={activity}
                  points={dailySeries(activity, entries, challenge.startDate, through)}
                />
              )}
            </Card>
          );
        })}
      </div>

      {!challenge.historyDeleted && days.length > 0 && (
        <Card className="gap-1 px-4 pt-4 pb-2">
          <h2 className="font-semibold">Day by day</h2>
          <p className="text-xs text-muted-foreground">Tap a day to record or correct it.</p>
          <DayHistory challenge={challenge} entries={entries} days={days} />
        </Card>
      )}

      {attempts.length > 1 && (
        <Card className="gap-1 px-4 pt-4 pb-2">
          <h2 className="font-semibold">Attempts</h2>
          <ol className="divide-y">
            {attempts.map((attempt, index) => (
              <li key={attempt.id}>
                <Link
                  href={`/challenges/${attempt.id}`}
                  aria-current={attempt.id === challenge.id ? "page" : undefined}
                  className={cn(
                    "-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-lg px-2 text-sm transition-colors hover:bg-muted",
                    attempt.id === challenge.id && "bg-muted",
                  )}
                >
                  <span>
                    Attempt {index + 1} · from {formatDate(attempt.startDate)}
                  </span>
                  <StatusBadge status={attempt.status} />
                </Link>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
