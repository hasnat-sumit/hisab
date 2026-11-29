import { Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { ActivityProgress, StatusBadge } from "@/components/challenges/activity-progress";
import { AddChallengeButton } from "@/components/challenges/add-challenge-button";
import { EmptyState } from "@/components/empty-state";
import { ModuleOff } from "@/components/module-off";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/page-skeleton";
import { Card } from "@/components/ui/card";
import { challengeDay, currentTotals } from "@/lib/challenges";
import { getChallenges } from "@/lib/data/challenges";
import { getSettings } from "@/lib/data/settings";
import { formatDate, today } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import type { ChallengeDTO, ChallengeProgressDTO } from "@/lib/types";

export const metadata: Metadata = { title: "Challenges" };

export default function ChallengesPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ChallengesContent />
    </Suspense>
  );
}

function dayText(challenge: ChallengeDTO, now: string): string {
  if (challenge.startDate > now) return `Starts ${formatDate(challenge.startDate)}`;
  const { day, total } = challengeDay(challenge, now);
  return total ? `Day ${day} of ${total}` : `Day ${day} · no end date`;
}

function ChallengeItem({
  challenge,
  entries,
  now,
}: {
  challenge: ChallengeDTO;
  entries: ChallengeProgressDTO[];
  now: string;
}) {
  const active = challenge.status === "active";
  const totals = currentTotals(challenge, entries, now);
  return (
    <li>
      <Link
        href={`/challenges/${challenge.id}`}
        className="-mx-2 grid gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-muted/60"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium wrap-anywhere">{challenge.name}</p>
            <p className="text-xs text-muted-foreground wrap-anywhere">
              {challenge.category} ·{" "}
              {active
                ? dayText(challenge, now)
                : `${formatDate(challenge.startDate)} – ${formatDate(challenge.endedOn ?? challenge.startDate)}`}
            </p>
          </div>
          {!active && <StatusBadge status={challenge.status} />}
        </div>
        <div className="grid gap-3">
          {totals.map((activity) => (
            <ActivityProgress
              key={activity.activityId}
              totals={activity}
              showName={totals.length > 1}
            />
          ))}
        </div>
      </Link>
    </li>
  );
}

async function ChallengesContent() {
  const user = await requireUser();
  const [settings, { challenges, entries }] = await Promise.all([
    getSettings(user.id),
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

  const now = today();
  const active = challenges.filter((c) => c.status === "active");
  // Most recently ended first.
  const history = challenges
    .filter((c) => c.status !== "active")
    .sort((a, b) => (b.endedOn ?? "").localeCompare(a.endedOn ?? ""));
  const categories = [...new Set(challenges.map((c) => c.category))].sort();

  return (
    <div className="space-y-6">
      <PageHeader title="Challenges">
        <AddChallengeButton categories={categories} />
      </PageHeader>

      <section className="space-y-2" aria-labelledby="active-challenges">
        <h2 id="active-challenges" className="font-semibold">
          Active
        </h2>
        <Card className="px-4 py-1">
          {active.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No active challenges"
              description="Start a challenge for any goal, for as long as you like. Track numbers, a total, or simply done or not done each day."
            />
          ) : (
            <ul className="divide-y">
              {active.map((challenge) => (
                <ChallengeItem
                  key={challenge.id}
                  challenge={challenge}
                  entries={entries[challenge.id] ?? []}
                  now={now}
                />
              ))}
            </ul>
          )}
        </Card>
      </section>

      {history.length > 0 && (
        <section className="space-y-2" aria-labelledby="challenge-history">
          <h2 id="challenge-history" className="font-semibold">
            History
          </h2>
          <Card className="px-4 py-1">
            <ul className="divide-y">
              {history.map((challenge) => (
                <ChallengeItem
                  key={challenge.id}
                  challenge={challenge}
                  entries={entries[challenge.id] ?? []}
                  now={now}
                />
              ))}
            </ul>
          </Card>
        </section>
      )}
    </div>
  );
}
