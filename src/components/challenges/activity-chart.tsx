"use client";

import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { DayPoint } from "@/lib/challenges";
import { formatDate } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { ChallengeActivityDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Bars get too thin to read beyond this, so older days are left out. */
const MAX_BARS = 60;

function shortDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

function TooltipBox({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="grid gap-0.5 rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10">
      <p className="font-medium">{title}</p>
      {lines.map((line) => (
        <p key={line} className="tabular-nums">
          {line}
        </p>
      ))}
    </div>
  );
}

const axisProps = {
  tick: { fontSize: 11, fill: "var(--muted-foreground)" },
  tickLine: false,
  axisLine: false,
} as const;

function DailyChart({ activity, points }: { activity: ChallengeActivityDTO; points: DayPoint[] }) {
  const shown = points.slice(-MAX_BARS);
  const unit = activity.unit ? ` ${activity.unit}` : "";
  return (
    <>
      <ResponsiveContainer width="100%" height={180} minWidth={0}>
        <ComposedChart data={shown} margin={{ top: 8, right: 4, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps} />
          <YAxis allowDecimals={false} width={44} {...axisProps} />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as DayPoint | undefined;
              if (!active || !point) return null;
              const lines =
                point.value === undefined
                  ? ["Not recorded"]
                  : [
                      `${formatNumber(point.value)}${unit} of ${formatNumber(point.target ?? 0)}`,
                      `${Math.round((point.value / (point.target || 1)) * 100)}% of target`,
                    ];
              return <TooltipBox title={formatDate(point.date)} lines={lines} />;
            }}
          />
          <Bar
            dataKey="value"
            name="Done"
            fill="var(--chart-1)"
            radius={[4, 4, 0, 0]}
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Line
            dataKey="target"
            name="Target"
            type="step"
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="text-xs text-muted-foreground">
        Bars: what you did each day. Dashed line: the daily target.
        {points.length > shown.length && ` Showing the last ${MAX_BARS} scheduled days.`}
      </p>
    </>
  );
}

function CumulativeChart({ activity, points }: { activity: ChallengeActivityDTO; points: DayPoint[] }) {
  const unit = activity.unit ? ` ${activity.unit}` : "";
  const target = activity.target ?? 0;
  const top = Math.max(target, points.at(-1)?.runningTotal ?? 0);
  return (
    <>
      <ResponsiveContainer width="100%" height={180} minWidth={0}>
        <LineChart data={points} margin={{ top: 12, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24} {...axisProps} />
          <YAxis domain={[0, Math.ceil(top * 1.05)]} width={44} {...axisProps} />
          <ReferenceLine
            y={target}
            stroke="var(--muted-foreground)"
            strokeDasharray="4 4"
            strokeWidth={2}
          />
          <Tooltip
            cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1 }}
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as DayPoint | undefined;
              if (!active || !point) return null;
              return (
                <TooltipBox
                  title={formatDate(point.date)}
                  lines={[
                    point.value === undefined
                      ? "Not recorded this day"
                      : `This day: ${formatNumber(point.value)}${unit}`,
                    `Total: ${formatNumber(point.runningTotal)} of ${formatNumber(target)}${unit}`,
                  ]}
                />
              );
            }}
          />
          <Line
            dataKey="runningTotal"
            name="Total so far"
            type="monotone"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      <p className="text-xs text-muted-foreground">
        Line: your running total. Dashed line: the total target.
      </p>
    </>
  );
}

function CompletionGrid({ points }: { points: DayPoint[] }) {
  return (
    <>
      <ul className="flex flex-wrap gap-1" aria-label="Days">
        {points.map((point) => {
          const state =
            point.completed === true ? "Done" : point.completed === false ? "Not done" : "Not recorded";
          return (
            <li
              key={point.date}
              title={`${formatDate(point.date)}: ${state}`}
              aria-label={`${formatDate(point.date)}: ${state}`}
              className={cn(
                "flex size-7 items-center justify-center rounded-md text-xs font-semibold",
                point.completed === true && "bg-primary text-primary-foreground",
                point.completed === false && "bg-destructive/15 text-destructive",
                point.completed === undefined && "border border-dashed text-muted-foreground",
              )}
            >
              {point.completed === true ? "✓" : point.completed === false ? "✗" : ""}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        ✓ done · ✗ not done · empty box: not recorded. One box per scheduled day, oldest first.
      </p>
    </>
  );
}

export function ActivityChart({
  activity,
  points,
}: {
  activity: ChallengeActivityDTO;
  points: DayPoint[];
}) {
  if (points.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No scheduled days yet.</p>;
  }
  if (activity.trackingType === "completionBased") return <CompletionGrid points={points} />;
  if (activity.trackingType === "cumulative") return <CumulativeChart activity={activity} points={points} />;
  return <DailyChart activity={activity} points={points} />;
}
