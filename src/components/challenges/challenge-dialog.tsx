"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

import { ChoiceChips } from "@/components/choice-chips";
import { FormField } from "@/components/form-field";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiFetch, showFormError } from "@/lib/api-client";
import { scheduleLabel } from "@/lib/challenges";
import {
  CHALLENGE_CATEGORY_SUGGESTIONS,
  EVERY_DAY,
  MAX_CHALLENGE_ACTIVITIES,
  TRACKING_TYPE_LABELS,
  TRACKING_TYPES,
  WEEKDAY_LABELS,
} from "@/lib/constants";
import { daysBetween, today } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { ChallengeDTO } from "@/lib/types";
import { cn } from "@/lib/utils";
import { challengeSchema } from "@/lib/validators";

type FormInput = z.input<typeof challengeSchema>;
type FormOutput = z.output<typeof challengeSchema>;

export type ChallengeDialogMode = "create" | "edit" | "restart";

const END_OPTIONS = [
  { value: "date", label: "End date" },
  { value: "days", label: "Number of days" },
  { value: "none", label: "No end date" },
];

const TYPE_OPTIONS = TRACKING_TYPES.map((type) => ({
  value: type,
  label: TRACKING_TYPE_LABELS[type],
}));

const TYPE_HINTS: Record<(typeof TRACKING_TYPES)[number], string> = {
  dailyNumerical: "A number each day against a daily target, like 30 push-ups.",
  completionBased: "Mark each day done or not done, like no sugar.",
  cumulative: "Add up towards one total, like 1,000 pages.",
};

const newActivity = (): FormInput["activities"][number] => ({
  name: "",
  trackingType: "dailyNumerical",
  unit: "",
  target: "",
  weekdays: [...EVERY_DAY],
});

function defaultValues(mode: ChallengeDialogMode, challenge?: ChallengeDTO): FormInput {
  if (!challenge) {
    return {
      name: "",
      description: "",
      category: "",
      startDate: today(),
      endMode: "days",
      endDate: "",
      days: "30",
      activities: [newActivity()],
    };
  }
  const activities = challenge.activities.map((activity) => ({
    // A restart starts with fresh activities, copied from the earlier attempt.
    id: mode === "edit" ? activity.id : undefined,
    name: activity.name,
    trackingType: activity.trackingType,
    unit: activity.unit ?? "",
    target: activity.target === undefined ? "" : String(activity.target),
    weekdays: [...activity.weekdays],
  }));
  if (mode === "restart") {
    const length = challenge.endDate
      ? daysBetween(challenge.startDate, challenge.endDate) + 1
      : undefined;
    return {
      name: challenge.name,
      description: challenge.description ?? "",
      category: challenge.category,
      startDate: today(),
      endMode: length ? "days" : "none",
      endDate: "",
      days: length ? String(length) : "",
      activities,
      restartOf: challenge.id,
    };
  }
  return {
    name: challenge.name,
    description: challenge.description ?? "",
    category: challenge.category,
    startDate: challenge.startDate,
    endMode: challenge.endDate ? "date" : "none",
    endDate: challenge.endDate ?? "",
    days: "",
    activities,
  };
}

function WeekdayPicker({
  value,
  onChange,
  idPrefix,
}: {
  value: number[];
  onChange: (days: number[]) => void;
  idPrefix: string;
}) {
  const everyDay = value.length === 7;
  return (
    <div role="group" aria-label="Scheduled days" className="flex flex-wrap gap-1.5">
      <button
        type="button"
        id={`${idPrefix}-every`}
        aria-pressed={everyDay}
        onClick={() => onChange(everyDay ? [] : [...EVERY_DAY])}
        className={cn(
          "min-h-9 rounded-full border px-3 text-xs font-medium transition-colors",
          everyDay ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
        )}
      >
        Every day
      </button>
      {WEEKDAY_LABELS.map((label, day) => {
        const selected = value.includes(day);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={selected}
            onClick={() =>
              onChange(selected ? value.filter((d) => d !== day) : [...value, day].sort())
            }
            className={cn(
              "min-h-9 min-w-11 rounded-full border px-2 text-xs font-medium transition-colors",
              selected ? "border-primary bg-primary/10 text-foreground" : "bg-card text-muted-foreground hover:bg-muted",
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function ChallengeForm({
  mode,
  challenge,
  activitiesLocked,
  datesLocked,
  categories,
  onDone,
}: {
  mode: ChallengeDialogMode;
  challenge?: ChallengeDTO;
  activitiesLocked: boolean;
  datesLocked: boolean;
  categories: string[];
  onDone: () => void;
}) {
  const router = useRouter();
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(challengeSchema),
    defaultValues: defaultValues(mode, challenge),
  });
  const { fields, append, remove } = useFieldArray({ control, name: "activities" });
  const endMode = useWatch({ control, name: "endMode" });
  const activities = useWatch({ control, name: "activities" });
  const suggestions = [...new Set([...categories, ...CHALLENGE_CATEGORY_SUGGESTIONS])];

  async function onSubmit(values: FormOutput) {
    try {
      const editing = mode === "edit" && challenge;
      await apiFetch(editing ? `/api/challenges/${challenge.id}` : "/api/challenges", {
        method: editing ? "PATCH" : "POST",
        body: values,
      });
      toast.success(
        mode === "edit" ? "Challenge updated" : mode === "restart" ? "New attempt started" : "Challenge started",
      );
      onDone();
      router.refresh();
    } catch (error) {
      showFormError(error, setError);
    }
  }

  const activitiesError =
    errors.activities?.message ?? errors.activities?.root?.message;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <FormField id="challenge-name" label="Challenge name" error={errors.name?.message}>
        <Input
          id="challenge-name"
          maxLength={60}
          autoComplete="off"
          placeholder="e.g. 30-day fitness"
          aria-invalid={Boolean(errors.name) || undefined}
          {...register("name")}
        />
      </FormField>
      <FormField id="challenge-category" label="Category" error={errors.category?.message}>
        <Input
          id="challenge-category"
          list="challenge-categories"
          maxLength={40}
          autoComplete="off"
          placeholder="e.g. Fitness"
          aria-invalid={Boolean(errors.category) || undefined}
          {...register("category")}
        />
        <datalist id="challenge-categories">
          {suggestions.map((category) => (
            <option key={category} value={category} />
          ))}
        </datalist>
      </FormField>
      <FormField id="challenge-description" label="Description" error={errors.description?.message}>
        <Input
          id="challenge-description"
          maxLength={300}
          placeholder="Optional"
          {...register("description")}
        />
      </FormField>

      {datesLocked ? (
        <p className="text-xs text-muted-foreground">
          Dates and activities stay as they were once a challenge ends.
        </p>
      ) : (
        <>
          <FormField id="challenge-start" label="Start date" error={errors.startDate?.message}>
            <Input
              id="challenge-start"
              type="date"
              aria-invalid={Boolean(errors.startDate) || undefined}
              {...register("startDate")}
            />
          </FormField>
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">How long</p>
            <Controller
              control={control}
              name="endMode"
              render={({ field }) => (
                <ChoiceChips
                  label="How long"
                  options={END_OPTIONS}
                  value={field.value ?? "date"}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
          {endMode === "date" && (
            <FormField id="challenge-end" label="End date" error={errors.endDate?.message}>
              <Input
                id="challenge-end"
                type="date"
                aria-invalid={Boolean(errors.endDate) || undefined}
                {...register("endDate")}
              />
            </FormField>
          )}
          {endMode === "days" && (
            <FormField id="challenge-days" label="Number of days" error={errors.days?.message}>
              <Input
                id="challenge-days"
                inputMode="numeric"
                autoComplete="off"
                placeholder="30"
                aria-invalid={Boolean(errors.days) || undefined}
                {...register("days")}
              />
            </FormField>
          )}
          {endMode === "none" && (
            <p className="-mt-2 text-xs text-muted-foreground">
              It runs until you mark it completed or abandoned.
            </p>
          )}
        </>
      )}

      <section className="grid gap-3" aria-label="Activities">
        <div>
          <h3 className="text-sm font-medium">Activities</h3>
          <p className="text-xs text-muted-foreground">
            {activitiesLocked
              ? "Progress is recorded, so targets and schedules are locked. You can still rename activities. Restart the challenge to change them."
              : "Each activity is tracked on its own, with its own target and days."}
          </p>
        </div>

        {fields.map((field, index) => {
          const activity = activities?.[index];
          const type = activity?.trackingType ?? "dailyNumerical";
          const activityErrors = errors.activities?.[index];
          const prefix = `activity-${field.id}`;
          return (
            <div key={field.id} className="grid gap-3 rounded-lg border p-3">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <FormField id={`${prefix}-name`} label="Activity" error={activityErrors?.name?.message}>
                    <Input
                      id={`${prefix}-name`}
                      maxLength={60}
                      autoComplete="off"
                      placeholder="e.g. Push-ups"
                      aria-invalid={Boolean(activityErrors?.name) || undefined}
                      {...register(`activities.${index}.name`)}
                    />
                  </FormField>
                </div>
                {!activitiesLocked && fields.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${activity?.name || "this activity"}`}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => remove(index)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                )}
              </div>

              {activitiesLocked ? (
                <p className="text-xs text-muted-foreground">
                  {TRACKING_TYPE_LABELS[type]}
                  {activity?.target !== undefined && activity.target !== "" &&
                    ` · ${formatNumber(Number(activity.target))}${activity.unit ? ` ${activity.unit}` : ""}${type === "dailyNumerical" ? " a day" : " in total"}`}
                  {" · "}
                  {scheduleLabel(activity?.weekdays ?? EVERY_DAY)}
                </p>
              ) : (
                <>
                  <div className="grid gap-1.5">
                    <Controller
                      control={control}
                      name={`activities.${index}.trackingType`}
                      render={({ field: typeField }) => (
                        <ChoiceChips
                          label="How to track it"
                          options={TYPE_OPTIONS}
                          value={typeField.value}
                          onChange={typeField.onChange}
                        />
                      )}
                    />
                    <p className="text-xs text-muted-foreground">{TYPE_HINTS[type]}</p>
                  </div>
                  {type !== "completionBased" && (
                    <div className="grid grid-cols-2 gap-3">
                      <FormField
                        id={`${prefix}-target`}
                        label={type === "dailyNumerical" ? "Target per day" : "Total target"}
                        error={activityErrors?.target?.message}
                      >
                        <Input
                          id={`${prefix}-target`}
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder={type === "dailyNumerical" ? "30" : "1000"}
                          aria-invalid={Boolean(activityErrors?.target) || undefined}
                          {...register(`activities.${index}.target`)}
                        />
                      </FormField>
                      <FormField id={`${prefix}-unit`} label="Unit" error={activityErrors?.unit?.message}>
                        <Input
                          id={`${prefix}-unit`}
                          maxLength={30}
                          autoComplete="off"
                          placeholder={type === "dailyNumerical" ? "push-ups" : "pages"}
                          {...register(`activities.${index}.unit`)}
                        />
                      </FormField>
                    </div>
                  )}
                  <div className="grid gap-1.5">
                    <p className="text-sm font-medium">Days</p>
                    <Controller
                      control={control}
                      name={`activities.${index}.weekdays`}
                      render={({ field: daysField }) => (
                        <WeekdayPicker
                          idPrefix={prefix}
                          value={daysField.value ?? []}
                          onChange={daysField.onChange}
                        />
                      )}
                    />
                    {activityErrors?.weekdays?.message && (
                      <p role="alert" className="text-xs text-destructive">
                        {activityErrors.weekdays.message}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {activitiesError && (
          <p role="alert" className="text-xs text-destructive">
            {activitiesError}
          </p>
        )}
        {!activitiesLocked && fields.length < MAX_CHALLENGE_ACTIVITIES && (
          <Button type="button" variant="outline" onClick={() => append(newActivity())}>
            <Plus aria-hidden />
            Add another activity
          </Button>
        )}
      </section>

      <SubmitButton pending={isSubmitting}>
        {mode === "edit" ? "Save changes" : mode === "restart" ? "Start new attempt" : "Start challenge"}
      </SubmitButton>
    </form>
  );
}

export function ChallengeDialog({
  open,
  onOpenChange,
  mode,
  challenge,
  activitiesLocked = false,
  categories,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: ChallengeDialogMode;
  challenge?: ChallengeDTO;
  /** Progress is recorded, so only activity names can change. */
  activitiesLocked?: boolean;
  /** Categories already used, offered as suggestions. */
  categories: string[];
}) {
  const ended = mode === "edit" && challenge !== undefined && challenge.status !== "active";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit" ? "Edit challenge" : mode === "restart" ? "Restart challenge" : "New challenge"}
          </DialogTitle>
          {mode === "restart" && (
            <DialogDescription>
              A fresh attempt with its own progress. The earlier attempt stays in your history.
            </DialogDescription>
          )}
        </DialogHeader>
        <ChallengeForm
          mode={mode}
          challenge={challenge}
          activitiesLocked={ended || activitiesLocked}
          datesLocked={ended}
          categories={categories}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
