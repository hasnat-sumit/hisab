import { Schema, type Types } from "mongoose";

import { defineModel } from "./define-model";

// One activity's record for one day. A day with no record is unrecorded,
// which is different from a recorded 0 or a recorded "not done".
export type ChallengeProgressDoc = {
  userId: string;
  challengeId: Types.ObjectId;
  activityId: Types.ObjectId;
  date: Date;
  /** For daily and total targets. */
  value?: number;
  /** For done-or-not activities. */
  completed?: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const challengeProgressSchema = new Schema<ChallengeProgressDoc>(
  {
    userId: { type: String, required: true },
    challengeId: { type: Schema.Types.ObjectId, required: true },
    activityId: { type: Schema.Types.ObjectId, required: true },
    date: { type: Date, required: true },
    value: { type: Number, min: 0 },
    completed: { type: Boolean },
  },
  { timestamps: true },
);

// One record per activity per day, even when two saves arrive at once.
challengeProgressSchema.index(
  { userId: 1, challengeId: 1, activityId: 1, date: 1 },
  { unique: true },
);
challengeProgressSchema.index({ userId: 1, challengeId: 1, date: 1 });

export const ChallengeProgress = defineModel("ChallengeProgress", challengeProgressSchema);
