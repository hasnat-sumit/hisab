import { ApiError, parseBody, withUser } from "@/lib/api";
import { changeChallenge, endChallenge } from "@/lib/data/challenges";
import { today } from "@/lib/dates";
import { challengeStatusSchema } from "@/lib/validators";

type Params = { id: string };

// Completing or abandoning keeps every record; it only adds a summary.
export const POST = withUser<Params>(async ({ request, user, params }) => {
  const { status } = await parseBody(request, challengeStatusSchema);
  await changeChallenge(params.id, user.id, async (challenge, session) => {
    if (challenge.status !== "active") {
      throw new ApiError(409, `This challenge is already ${challenge.status}.`);
    }
    await endChallenge(challenge, status, today(), session);
  });
  return Response.json({ id: params.id });
});
