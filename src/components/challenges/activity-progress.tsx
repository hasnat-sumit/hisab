import { activityResult, formatPercent, headlinePercent, scheduleLabel } from "@/lib/challenges";
import type { ChallengeStatus } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import type { ActivityTotalsDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<ChallengeStatus, string> = {
  active: "Active",
  completed: "Completed",
  abandoned: "Abandoned",
};

export function StatusBadge({ status }: { status: ChallengeStatus }) {
  return (
    <span
      className={cn(
        "inline-block shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
        status === "active" && "bg-muted text-foreground",
        status === "completed" && "bg-accent text-accent-foreground",
        status === "abandoned" && "bg-destructive/10 text-destructive",
      )}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

function withUnit(value: number, unit?: string): string {
  return unit ? `${formatNumber(value)} ${unit}` : formatNumber(value);
}

/** The main figures of one activity, as words. */
export function totalsText(totals: ActivityTotalsDTO): { main: string; detail: string } {
  const result = activityResult(totals);
  const coverage =
    result.coverage === null
      ? "nothing scheduled yet"
      : `recorded ${totals.recordedDays} of ${totals.scheduledDays} days`;

  if (totals.trackingType === "completionBased") {
    return {
      main:
        totals.recordedDays === 0
          ? "Nothing recorded yet"
          : `Done ${totals.completedDays} of ${totals.recordedDays} recorded days`,
      detail: `${scheduleLabel(totals.weekdays)} · ${coverage}`,
    };
  }
  if (totals.trackingType === "dailyNumerical") {
    return {
      main: `${withUnit(totals.actualTotal, totals.unit)} of ${formatNumber(totals.targetTotal ?? 0)} so far`,
      detail: `${withUnit(totals.target ?? 0, totals.unit)} a day, ${scheduleLabel(totals.weekdays).toLowerCase()} · ${coverage}`,
    };
  }
  return {
    main: `${withUnit(totals.actualTotal, totals.unit)} of ${formatNumber(totals.targetTotal ?? 0)}`,
    detail: `Total target · ${scheduleLabel(totals.weekdays).toLowerCase()} · ${coverage}`,
  };
}

/** One activity's name, result and a bar. Over 100% is shown, never capped. */
export function ActivityProgress({
  totals,
  showName = true,
}: {
  totals: ActivityTotalsDTO;
  /** Off when the challenge has one activity, which shares its name. */
  showName?: boolean;
}) {
  const percent = headlinePercent(totals);
  const bar = Math.min(100, Math.max(0, percent ?? 0));
  const over = percent !== null && percent > 100 && totals.trackingType !== "completionBased";
  const { main, detail } = totalsText(totals);
  const label = totals.trackingType === "completionBased" ? "done" : "of target";

  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <p
          className={cn(
            "min-w-0 text-sm wrap-anywhere",
            showName ? "font-medium" : "text-muted-foreground",
          )}
        >
          {showName ? totals.name : "Progress"}
        </p>
        <p className="shrink-0 text-sm font-semibold tabular-nums">
          {formatPercent(percent)}
          {percent !== null && (
            <span className="ml-1 text-xs font-normal text-muted-foreground">{label}</span>
          )}
        </p>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${totals.name}: ${formatPercent(percent)} ${label}`}
      >
        <div className="h-full rounded-full bg-primary" style={{ width: `${bar}%` }} />
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        {main}
        {over && (
          <span className="font-medium text-income">
            {" "}
            · {Math.round(percent - 100)}% above target
          </span>
        )}
      </p>
      <p className="text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}
