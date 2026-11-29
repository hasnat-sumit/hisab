import { ApiError, withUser } from "@/lib/api";
import { changeChallenge, refreshSummary } from "@/lib/data/challenges";
import { ChallengeProgress } from "@/lib/models/challenge-progress";

type Params = { id: string };

// Deletes the day-by-day records of an ended challenge for good. The summary
// is recalculated first and kept, and the challenge itself stays.
export const DELETE = withUser<Params>(async ({ user, params }) => {
  await changeChallenge(params.id, user.id, async (challenge, session) => {
    if (challenge.status === "active") {
      throw new ApiError(409, "Finish or abandon the challenge before deleting its daily history.");
    }
    if (challenge.historyDeletedAt) return;
    await refreshSummary(challenge, session);
    challenge.historyDeletedAt = new Date();
    await ChallengeProgress.deleteMany(
      { userId: user.id, challengeId: challenge._id },
      { session },
    );
  });
  return new Response(null, { status: 204 });
});
