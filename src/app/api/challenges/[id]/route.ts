import { ApiError, fieldError, parseBody, withUser } from "@/lib/api";
import {
  changeChallenge,
  challengeDTOOf,
  deleteChallenge,
  hasProgress,
  refreshSummary,
} from "@/lib/data/challenges";
import { formatDate, toDate } from "@/lib/dates";
import type { ChallengeActivityDTO } from "@/lib/types";
import { challengeSchema } from "@/lib/validators";

type Params = { id: string };

type ActivityInput = Omit<ChallengeActivityDTO, "id"> & { id?: string };

/** Whether the activities would be measured exactly as before. */
function sameMeasures(before: ChallengeActivityDTO[], after: ActivityInput[]): boolean {
  if (before.length !== after.length) return false;
  return after.every((activity) => {
    const old = before.find((b) => b.id === activity.id);
    return (
      old !== undefined &&
      old.trackingType === activity.trackingType &&
      old.target === activity.target &&
      (old.unit ?? "") === (activity.unit ?? "") &&
      old.weekdays.join() === activity.weekdays.join()
    );
  });
}

export const PATCH = withUser<Params>(async ({ request, user, params }) => {
  const data = await parseBody(request, challengeSchema);

  await changeChallenge(params.id, user.id, async (challenge, session) => {
    const current = challengeDTOOf(challenge);
    const sameDates =
      current.startDate === data.startDate && current.endDate === data.endDate;

    if (current.status !== "active") {
      // Its summary covers these dates and activities, so only the names change.
      if (!sameDates || !sameMeasures(current.activities, data.activities)) {
        throw new ApiError(
          409,
          "Dates and activities cannot change after a challenge ends. Restart it to try different ones.",
        );
      }
    } else {
      const { first, last } = await hasProgress(challenge._id, user.id, session);
      if (first && data.startDate > first) {
        throw fieldError(
          "startDate",
          `Progress is recorded from ${formatDate(first)}, so pick that day or earlier.`,
        );
      }
      if (last && data.endDate && data.endDate < last) {
        throw fieldError(
          data.endMode === "date" ? "endDate" : "days",
          `Progress is recorded up to ${formatDate(last)}, so end on that day or later.`,
        );
      }
      // Targets stay as set, so earlier days keep their percentages.
      if (first && !sameMeasures(current.activities, data.activities)) {
        throw new ApiError(
          409,
          "Activities and targets are locked once progress is recorded. Restart the challenge to change them.",
        );
      }
      challenge.startDate = toDate(data.startDate);
      challenge.endDate = data.endDate ? toDate(data.endDate) : undefined;
      if (!first) {
        challenge.set(
          "activities",
          data.activities.map((activity) => ({
            ...(activity.id ? { _id: activity.id } : {}),
            name: activity.name,
            trackingType: activity.trackingType,
            unit: activity.unit,
            target: activity.target,
            weekdays: activity.weekdays,
          })),
        );
      }
    }

    challenge.name = data.name;
    challenge.description = data.description;
    challenge.category = data.category;
    // Renaming an activity keeps its records, which are linked by id.
    for (const activity of data.activities) {
      const existing = activity.id ? challenge.activities.id(activity.id) : null;
      if (existing) existing.name = activity.name;
    }
    await refreshSummary(challenge, session);
  });
  return Response.json({ id: params.id });
});

export const DELETE = withUser<Params>(async ({ user, params }) => {
  await deleteChallenge(params.id, user.id);
  return new Response(null, { status: 204 });
});
