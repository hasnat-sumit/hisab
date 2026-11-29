import { ChevronRight, Trophy } from "lucide-react";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { canRecordOn, challengeDay } from "@/lib/challenges";
import type { ChallengeList } from "@/lib/data/challenges";
import { today } from "@/lib/dates";

/** Active challenges at a glance: how far along, and what is left to record today. */
export function ChallengesSummary({ list }: { list: ChallengeList }) {
  const now = today();
  const active = list.challenges.filter((c) => c.status === "active");

  if (active.length === 0) {
    return (
      <Link
        href="/challenges"
        className="flex min-h-14 items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted"
      >
        <Trophy className="size-5 text-muted-foreground" aria-hidden />
        <span className="flex-1 text-sm">No active challenges. Start one for any goal.</span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>
    );
  }

  return (
    <Card className="gap-1 px-4 pt-4 pb-1">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Challenges</h2>
        <Link href="/challenges" className="text-sm font-medium text-primary">
          See all
        </Link>
      </div>
      <ul className="divide-y">
        {active.slice(0, 3).map((challenge) => {
          const { day, total } = challengeDay(challenge, now);
          const dueToday = challenge.activities.filter((activity) =>
            canRecordOn(challenge, activity, now, now),
          );
          const entries = list.entries[challenge.id] ?? [];
          const recordedToday = dueToday.filter((activity) =>
            entries.some((e) => e.activityId === activity.id && e.date === now),
          ).length;
          return (
            <li key={challenge.id}>
              <Link
                href={`/challenges/${challenge.id}`}
                className="-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{challenge.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {challenge.startDate > now
                      ? "Not started yet"
                      : total
                        ? `Day ${day} of ${total}`
                        : `Day ${day}`}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-muted-foreground">
                  {dueToday.length === 0
                    ? "Nothing today"
                    : `Today: ${recordedToday} of ${dueToday.length} recorded`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
