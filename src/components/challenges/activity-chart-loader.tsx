"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/skeleton";
import type { DayPoint } from "@/lib/challenges";
import type { ChallengeActivityDTO } from "@/lib/types";

// The chart library is large, so it loads after the page.
const ActivityChart = dynamic(
  () => import("@/components/challenges/activity-chart").then((mod) => mod.ActivityChart),
  { ssr: false, loading: () => <Skeleton className="h-45 rounded-lg" /> },
);

export function ActivityChartLoader(props: {
  activity: ChallengeActivityDTO;
  points: DayPoint[];
}) {
  return <ActivityChart {...props} />;
}
