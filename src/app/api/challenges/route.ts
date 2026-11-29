import { Types } from "mongoose";

import { parseBody, withUser } from "@/lib/api";
import { findRestartSource } from "@/lib/data/challenges";
import { toDate } from "@/lib/dates";
import { Challenge } from "@/lib/models/challenge";
import { challengeSchema } from "@/lib/validators";

// A new challenge, or a fresh attempt at a finished one. Restarting never
// changes the earlier attempt: it only links to it.
export const POST = withUser(async ({ request, user }) => {
  const data = await parseBody(request, challengeSchema);
  const source = data.restartOf ? await findRestartSource(data.restartOf, user.id) : undefined;

  const challenge = await Challenge.create({
    userId: user.id,
    name: data.name,
    description: data.description,
    category: data.category,
    status: "active",
    startDate: toDate(data.startDate),
    endDate: data.endDate ? toDate(data.endDate) : undefined,
    activities: data.activities.map((activity) => ({
      name: activity.name,
      trackingType: activity.trackingType,
      unit: activity.unit,
      target: activity.target,
      weekdays: activity.weekdays,
    })),
    seriesId: source?.seriesId ?? new Types.ObjectId(),
    previousAttemptId: source?._id,
  });
  return Response.json({ id: challenge.id }, { status: 201 });
});
