"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";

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
import { apiFetch, showFormError } from "@/lib/api-client";
import { CHALLENGE_CATEGORY_SUGGESTIONS, EVERY_DAY } from "@/lib/constants";
import { daysBetween, today } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { ChallengeDTO } from "@/lib/types";
import { challengeFormSchema } from "@/lib/validators";

type FormInput = z.input<typeof challengeFormSchema>;
type FormOutput = z.output<typeof challengeFormSchema>;

export type ChallengeDialogMode = "create" | "edit" | "restart";

const END_OPTIONS = [
  { value: "date", label: "End date" },
  { value: "days", label: "Days" },
  { value: "none", label: "No end" },
];

/** A challenge made with this popup: one number target, every day. */
function isSimple(challenge?: ChallengeDTO): boolean {
  return (
    !challenge ||
    (challenge.activities.length === 1 &&
      challenge.activities[0].trackingType === "dailyNumerical")
  );
}

function defaultValues(mode: ChallengeDialogMode, challenge?: ChallengeDTO): FormInput {
  const activity = isSimple(challenge) ? challenge?.activities[0] : undefined;
  const target = activity?.target === undefined ? "" : String(activity.target);
  const unit = activity?.unit ?? "";
  if (!challenge) {
    return {
      name: "",
      category: "",
      target: "",
      unit: "",
      startDate: today(),
      endMode: "days",
      endDate: "",
      days: "30",
    };
  }
  if (mode === "restart") {
    const length = challenge.endDate
      ? daysBetween(challenge.startDate, challenge.endDate) + 1
      : undefined;
    return {
      name: challenge.name,
      category: challenge.category,
      target,
      unit,
      startDate: today(),
      endMode: length ? "days" : "none",
      endDate: "",
      days: length ? String(length) : "",
    };
  }
  return {
    name: challenge.name,
    category: challenge.category,
    target,
    unit,
    startDate: challenge.startDate,
    endMode: challenge.endDate ? "date" : "none",
    endDate: challenge.endDate ?? "",
    days: "",
  };
}

function ChallengeForm({
  mode,
  challenge,
  targetLocked,
  datesLocked,
  categories,
  onDone,
}: {
  mode: ChallengeDialogMode;
  challenge?: ChallengeDTO;
  targetLocked: boolean;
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
    resolver: zodResolver(challengeFormSchema),
    defaultValues: defaultValues(mode, challenge),
  });
  const endMode = useWatch({ control, name: "endMode" });
  const suggestions = [...new Set([...categories, ...CHALLENGE_CATEGORY_SUGGESTIONS])];
  const simple = isSimple(challenge);
  const current = simple ? challenge?.activities[0] : undefined;

  async function onSubmit(values: FormOutput) {
    if (!targetLocked && values.target === undefined) {
      setError("target", { message: "Enter a target per day." });
      return;
    }
    const keepIds = mode === "edit";
    const activities =
      targetLocked && challenge
        ? challenge.activities.map((activity) => ({
            ...activity,
            id: keepIds ? activity.id : undefined,
            // The single activity carries the challenge's name.
            name: simple ? values.name : activity.name,
          }))
        : [
            {
              id: keepIds ? current?.id : undefined,
              name: values.name,
              trackingType: "dailyNumerical" as const,
              target: values.target,
              unit: values.unit,
              weekdays: current?.weekdays ?? [...EVERY_DAY],
            },
          ];
    const body = {
      name: values.name,
      category: values.category,
      startDate: values.startDate,
      endMode: values.endMode,
      endDate: values.endDate,
      // Not in the popup, but kept if an older challenge has one.
      description: challenge?.description,
      activities,
      restartOf: mode === "restart" ? challenge?.id : undefined,
    };

    try {
      const editing = mode === "edit" && challenge;
      await apiFetch(editing ? `/api/challenges/${challenge.id}` : "/api/challenges", {
        method: editing ? "PATCH" : "POST",
        body,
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

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <FormField id="challenge-name" label="Name" error={errors.name?.message}>
        <Input
          id="challenge-name"
          maxLength={60}
          autoComplete="off"
          placeholder="e.g. 30-day push-ups"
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

      {targetLocked ? (
        <p className="text-xs text-muted-foreground">
          {current?.target !== undefined
            ? `Target ${formatNumber(current.target)}${current.unit ? ` ${current.unit}` : ""} a day. `
            : ""}
          {datesLocked
            ? "The target and dates stay as they were once a challenge ends."
            : simple
              ? "The target is locked once progress is recorded. Restart the challenge to change it."
              : "Its activities stay as they are."}
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <FormField id="challenge-target" label="Target per day" error={errors.target?.message}>
            <Input
              id="challenge-target"
              inputMode="decimal"
              autoComplete="off"
              placeholder="30"
              aria-invalid={Boolean(errors.target) || undefined}
              {...register("target")}
            />
          </FormField>
          <FormField id="challenge-unit" label="Unit" error={errors.unit?.message}>
            <Input
              id="challenge-unit"
              maxLength={30}
              autoComplete="off"
              placeholder="push-ups"
              {...register("unit")}
            />
          </FormField>
        </div>
      )}

      {!datesLocked && (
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
  /** Progress is recorded, so the target cannot change. */
  activitiesLocked?: boolean;
  /** Categories already used, offered as suggestions. */
  categories: string[];
}) {
  const ended = mode === "edit" && challenge !== undefined && challenge.status !== "active";
  // A restart gets fresh progress, so its target can change.
  const locked = mode === "edit" && (ended || activitiesLocked);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit" ? "Edit challenge" : mode === "restart" ? "Restart challenge" : "New challenge"}
          </DialogTitle>
          {mode === "restart" && (
            <DialogDescription>
              A fresh attempt. The earlier one stays in your history.
            </DialogDescription>
          )}
        </DialogHeader>
        <ChallengeForm
          mode={mode}
          challenge={challenge}
          targetLocked={locked || !isSimple(challenge)}
          datesLocked={ended}
          categories={categories}
          onDone={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
