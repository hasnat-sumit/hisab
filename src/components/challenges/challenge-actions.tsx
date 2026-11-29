"use client";

import { Ban, CalendarPlus, CheckCircle2, Eraser, Pencil, RotateCcw } from "lucide-react";
import { useState } from "react";

import { ChallengeDialog } from "@/components/challenges/challenge-dialog";
import { ProgressDialog } from "@/components/challenges/progress-dialog";
import { ConfirmAction } from "@/components/confirm-action";
import { ConfirmDelete } from "@/components/confirm-delete";
import { Button } from "@/components/ui/button";
import { countedThrough } from "@/lib/challenges";
import { formatDate, today, weekdayOf } from "@/lib/dates";
import type { ChallengeDTO, ChallengeProgressDTO } from "@/lib/types";

export function ChallengeActions({
  challenge,
  entries,
  categories,
}: {
  challenge: ChallengeDTO;
  entries: ChallengeProgressDTO[];
  categories: string[];
}) {
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const active = challenge.status === "active";
  const now = today();
  const last = countedThrough(challenge, now);
  const started = challenge.startDate <= now;
  const canRecord = !challenge.historyDeleted && started;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {canRecord && (
        <Button onClick={() => setRecording(true)}>
          <CalendarPlus aria-hidden />
          Record progress
        </Button>
      )}
      {active && (
        <>
          <ConfirmAction
            label="Complete"
            icon={<CheckCircle2 aria-hidden />}
            title="Mark this challenge completed?"
            description="It moves to your history with a summary of each activity. You can still correct earlier days afterwards."
            confirmLabel="Mark completed"
            url={`/api/challenges/${challenge.id}/status`}
            body={{ status: "completed" }}
            successMessage="Challenge completed"
          />
          <ConfirmAction
            label="Abandon"
            icon={<Ban aria-hidden />}
            title="Abandon this challenge?"
            description="Nothing is deleted. It moves to your history with a summary, and you can restart it any time."
            confirmLabel="Abandon"
            url={`/api/challenges/${challenge.id}/status`}
            body={{ status: "abandoned" }}
            successMessage="Challenge abandoned"
            destructive
          />
        </>
      )}
      {!active && (
        <Button variant="outline" size="sm" onClick={() => setRestarting(true)}>
          <RotateCcw aria-hidden />
          Restart
        </Button>
      )}
      {!active && !challenge.historyDeleted && (
        <ConfirmAction
          label="Delete daily history"
          icon={<Eraser aria-hidden />}
          title="Delete the daily history?"
          description="Every day-by-day record is deleted for good and cannot be recovered. The challenge and its summary of each activity stay, but the daily charts and day list are gone and days can no longer be edited."
          confirmLabel="Delete history"
          url={`/api/challenges/${challenge.id}/history`}
          method="DELETE"
          successMessage="Daily history deleted"
          destructive
        />
      )}
      <div className="ml-auto flex">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Edit ${challenge.name}`}
          className="text-muted-foreground"
          onClick={() => setEditing(true)}
        >
          <Pencil aria-hidden />
        </Button>
        <ConfirmDelete
          url={`/api/challenges/${challenge.id}`}
          itemLabel={`Delete ${challenge.name}`}
          title="Delete this challenge for good?"
          description="The challenge, its daily records and its summary are all deleted. This cannot be undone. Other attempts at it stay."
          successMessage="Challenge deleted"
          afterDeleteHref="/challenges"
        />
      </div>

      {canRecord && (
        <ProgressDialog
          open={recording}
          onOpenChange={setRecording}
          challenge={challenge}
          entries={entries}
          date={last}
        />
      )}
      <ChallengeDialog
        open={editing}
        onOpenChange={setEditing}
        mode="edit"
        challenge={challenge}
        activitiesLocked={entries.length > 0}
        categories={categories}
      />
      {!active && (
        <ChallengeDialog
          open={restarting}
          onOpenChange={setRestarting}
          mode="restart"
          challenge={challenge}
          categories={categories}
        />
      )}
      {!started && (
        <p className="basis-full text-xs text-muted-foreground">
          Starts on {formatDate(challenge.startDate)}. You can record progress from then.
        </p>
      )}
    </div>
  );
}

function shortValue(entry: ChallengeProgressDTO | undefined): string {
  if (!entry) return "Not recorded";
  if (entry.completed !== undefined) return entry.completed ? "✓ Done" : "✗ Not done";
  return String(entry.value ?? "–");
}

/** Every scheduled day, newest first, with what was recorded. Tap a day to edit it. */
export function DayHistory({
  challenge,
  entries,
  days,
}: {
  challenge: ChallengeDTO;
  entries: ChallengeProgressDTO[];
  /** Days with at least one activity scheduled, newest first. */
  days: string[];
}) {
  const [showAll, setShowAll] = useState(false);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const shown = showAll ? days : days.slice(0, 14);
  const byKey = new Map(entries.map((entry) => [`${entry.activityId}|${entry.date}`, entry]));

  return (
    <>
      <ul className="divide-y">
        {shown.map((date) => (
          <li key={date}>
            <button
              type="button"
              onClick={() => setEditingDate(date)}
              className="-mx-2 flex min-h-12 w-[calc(100%+1rem)] items-start gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted"
            >
              <span className="w-24 shrink-0 text-sm font-medium tabular-nums">
                {formatDate(date)}
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5 text-sm">
                {challenge.activities
                  .filter((activity) => activity.weekdays.includes(weekdayOf(date)))
                  .map((activity) => (
                  <span key={activity.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate text-muted-foreground">{activity.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {shortValue(byKey.get(`${activity.id}|${date}`))}
                    </span>
                  </span>
                ))}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {days.length > shown.length && (
        <Button variant="ghost" size="sm" className="mt-1" onClick={() => setShowAll(true)}>
          Show all {days.length} days
        </Button>
      )}
      <ProgressDialog
        open={editingDate !== null}
        onOpenChange={(open) => !open && setEditingDate(null)}
        challenge={challenge}
        entries={entries}
        date={editingDate ?? countedThrough(challenge, today())}
      />
    </>
  );
}
