"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ChoiceChips } from "@/components/choice-chips";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api-client";
import { canRecordOn, countedThrough } from "@/lib/challenges";
import { formatDate, isValidISODate, today } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { ChallengeDTO, ChallengeProgressDTO } from "@/lib/types";
import { challengeProgressSchema } from "@/lib/validators";

const COMPLETION_OPTIONS = [
  { value: "done", label: "Done" },
  { value: "not-done", label: "Not done" },
  { value: "", label: "Not recorded" },
];

/** What the form shows for each activity: text for numbers, a choice for done. */
type Values = Record<string, string>;

function valuesFor(entries: ChallengeProgressDTO[], date: string): Values {
  const values: Values = {};
  for (const entry of entries) {
    if (entry.date !== date) continue;
    if (entry.completed !== undefined) {
      values[entry.activityId] = entry.completed ? "done" : "not-done";
    } else if (entry.value !== undefined) {
      values[entry.activityId] = String(entry.value);
    }
  }
  return values;
}

function ProgressForm({
  challenge,
  entries,
  initialDate,
  onDone,
}: {
  challenge: ChallengeDTO;
  entries: ChallengeProgressDTO[];
  initialDate: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const now = today();
  const last = countedThrough(challenge, now);
  const [date, setDate] = useState(initialDate);
  const [values, setValues] = useState<Values>(() => valuesFor(entries, initialDate));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const validDate = isValidISODate(date);
  const scheduled = validDate
    ? challenge.activities.filter((activity) => canRecordOn(challenge, activity, date, now))
    : [];

  function changeDate(next: string) {
    setDate(next);
    setErrors({});
    if (isValidISODate(next)) setValues(valuesFor(entries, next));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = {
      date,
      entries: scheduled.map((activity) =>
        activity.trackingType === "completionBased"
          ? {
              activityId: activity.id,
              completed: values[activity.id] ? values[activity.id] === "done" : null,
            }
          : { activityId: activity.id, value: values[activity.id] ?? "" },
      ),
    };
    const parsed = challengeProgressSchema.safeParse(body);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const index = issue.path[1];
        const key = typeof index === "number" ? scheduled[index]?.id : "date";
        if (key) next[key] ??= issue.message;
      }
      setErrors(next);
      return;
    }

    setSaving(true);
    try {
      await apiFetch(`/api/challenges/${challenge.id}/progress`, {
        method: "PUT",
        body: parsed.data,
      });
      toast.success(`Saved ${formatDate(date)}`);
      onDone();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <FormField id="progress-date" label="Day" error={errors.date}>
        <Input
          id="progress-date"
          type="date"
          min={challenge.startDate}
          max={last}
          value={date}
          onChange={(event) => changeDate(event.target.value)}
        />
      </FormField>

      {scheduled.length === 0 ? (
        <p className="rounded-lg bg-muted/60 px-3 py-4 text-center text-sm text-muted-foreground">
          {!validDate
            ? "Pick a day."
            : date > last
              ? "You can record today and earlier days, not future ones."
              : date < challenge.startDate
                ? `The challenge starts on ${formatDate(challenge.startDate)}.`
                : "No activity is scheduled on this day."}
        </p>
      ) : (
        scheduled.map((activity) => {
          const id = `progress-${activity.id}`;
          if (activity.trackingType === "completionBased") {
            return (
              <div key={activity.id} className="grid gap-1.5">
                <p className="text-sm font-medium wrap-anywhere">{activity.name}</p>
                <ChoiceChips
                  label={activity.name}
                  options={COMPLETION_OPTIONS}
                  value={values[activity.id] ?? ""}
                  onChange={(value) => setValues({ ...values, [activity.id]: value })}
                />
              </div>
            );
          }
          const hint =
            activity.trackingType === "dailyNumerical"
              ? `Target ${formatNumber(activity.target ?? 0)} for the day`
              : "Amount done this day, added to your total";
          return (
            <FormField
              key={activity.id}
              id={id}
              label={`${activity.name}${activity.unit ? ` (${activity.unit})` : ""}`}
              error={errors[activity.id]}
            >
              <Input
                id={id}
                inputMode="decimal"
                autoComplete="off"
                placeholder="Not recorded"
                value={values[activity.id] ?? ""}
                aria-invalid={Boolean(errors[activity.id]) || undefined}
                onChange={(event) => setValues({ ...values, [activity.id]: event.target.value })}
              />
              <p className="text-xs text-muted-foreground">{hint}</p>
            </FormField>
          );
        })
      )}

      {scheduled.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">
            Leave a box empty to keep the day unrecorded. Enter 0 to record that you did none.
          </p>
          <SubmitButton pending={saving}>Save</SubmitButton>
        </>
      )}
    </form>
  );
}

export function ProgressDialog({
  open,
  onOpenChange,
  challenge,
  entries,
  date,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  challenge: ChallengeDTO;
  entries: ChallengeProgressDTO[];
  /** The day to open on. */
  date: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record progress</DialogTitle>
          <DialogDescription className="wrap-anywhere">{challenge.name}</DialogDescription>
        </DialogHeader>
        {/* A new key per opening starts the form from that day's records. */}
        {open && (
          <ProgressForm
            key={date}
            challenge={challenge}
            entries={entries}
            initialDate={date}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
