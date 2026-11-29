import { ApiError, fieldError, parseBody, withUser } from "@/lib/api";
import { changeChallenge, challengeDTOOf, refreshSummary } from "@/lib/data/challenges";
import { canRecordOn, countedThrough } from "@/lib/challenges";
import { formatDate, toDate, today } from "@/lib/dates";
import { ChallengeProgress } from "@/lib/models/challenge-progress";
import { challengeProgressSchema } from "@/lib/validators";

type Params = { id: string };

// Saves one day's records. An empty value clears a record, leaving the day
// unrecorded, which is different from a recorded 0 or "not done".
export const PUT = withUser<Params>(async ({ request, user, params }) => {
  const { date, entries } = await parseBody(request, challengeProgressSchema);
  const now = today();

  await changeChallenge(params.id, user.id, async (challenge, session) => {
    if (challenge.historyDeletedAt) {
      throw new ApiError(409, "The daily history of this challenge was deleted, so it cannot be edited.");
    }
    const dto = challengeDTOOf(challenge);
    if (date < dto.startDate) {
      throw fieldError("date", `The challenge starts on ${formatDate(dto.startDate)}.`);
    }
    const last = countedThrough(dto, now);
    if (date > last) {
      throw fieldError(
        "date",
        last === now
          ? "You can record today and earlier days, not future ones."
          : `The challenge ended on ${formatDate(last)}.`,
      );
    }

    for (const entry of entries) {
      const activity = dto.activities.find((a) => a.id === entry.activityId);
      if (!activity) throw new ApiError(422, "That activity is not part of this challenge.");
      if (!canRecordOn(dto, activity, date, now)) {
        throw new ApiError(422, `${activity.name} is not scheduled on ${formatDate(date)}.`);
      }

      const filter = {
        userId: user.id,
        challengeId: challenge._id,
        activityId: entry.activityId,
        date: toDate(date),
      };
      const recorded =
        activity.trackingType === "completionBased"
          ? typeof entry.completed === "boolean"
            ? { completed: entry.completed }
            : null
          : entry.value !== undefined
            ? { value: entry.value }
            : null;

      if (recorded) {
        await ChallengeProgress.updateOne(
          filter,
          { $set: recorded, $unset: "value" in recorded ? { completed: 1 } : { value: 1 } },
          { upsert: true, session },
        );
      } else {
        await ChallengeProgress.deleteOne(filter, { session });
      }
    }
    // A correction after the end changes how the challenge went.
    await refreshSummary(challenge, session);
  });
  return Response.json({ date });
});
