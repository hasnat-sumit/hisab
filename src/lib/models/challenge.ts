import { Schema, type Types } from "mongoose";

import { CHALLENGE_STATUSES, TRACKING_TYPES, type ChallengeStatus, type TrackingType } from "../constants";
import { defineModel } from "./define-model";

export type ChallengeActivityDoc = {
  _id: Types.ObjectId;
  name: string;
  trackingType: TrackingType;
  unit?: string;
  /** Per day for a daily target, for the whole challenge for a total target. */
  target?: number;
  /** Days of the week, 0 for Sunday. */
  weekdays: number[];
};

export type ActivityTotalsDoc = {
  activityId: Types.ObjectId;
  name: string;
  trackingType: TrackingType;
  unit?: string;
  target?: number;
  weekdays: number[];
  scheduledDays: number;
  recordedDays: number;
  completedDays: number;
  notCompletedDays: number;
  actualTotal: number;
  targetTotal?: number;
};

/** Kept from the moment a challenge ends, so it outlives its daily records. */
export type ChallengeSummaryDoc = {
  name: string;
  category: string;
  status: ChallengeStatus;
  startDate: Date;
  endDate?: Date;
  endedOn: Date;
  recordedDays: number;
  activities: ActivityTotalsDoc[];
};

// One attempt at a personal goal. It never touches Finance, Loans or Vehicles.
export type ChallengeDoc = {
  userId: string;
  name: string;
  description?: string;
  category: string;
  status: ChallengeStatus;
  startDate: Date;
  /** Absent for a challenge with no end date. */
  endDate?: Date;
  /** The day it was completed or abandoned. */
  endedOn?: Date;
  activities: Types.DocumentArray<ChallengeActivityDoc & Types.Subdocument>;
  summary?: ChallengeSummaryDoc;
  /** Set once the daily records are deleted; the summary is all that is left. */
  historyDeletedAt?: Date;
  /** Shared by every attempt at the same challenge. */
  seriesId: Types.ObjectId;
  /** The attempt this one restarted, while it still exists. */
  previousAttemptId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

const activitySchema = new Schema<ChallengeActivityDoc>({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  trackingType: { type: String, enum: TRACKING_TYPES, required: true },
  unit: { type: String, trim: true, maxlength: 30 },
  target: { type: Number, min: 0.01 },
  weekdays: { type: [Number], required: true },
});

const totalsSchema = new Schema<ActivityTotalsDoc>(
  {
    activityId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    trackingType: { type: String, enum: TRACKING_TYPES, required: true },
    unit: { type: String },
    target: { type: Number },
    weekdays: { type: [Number], default: [] },
    scheduledDays: { type: Number, required: true },
    recordedDays: { type: Number, required: true },
    completedDays: { type: Number, required: true },
    notCompletedDays: { type: Number, required: true },
    actualTotal: { type: Number, required: true },
    targetTotal: { type: Number },
  },
  { _id: false },
);

const summarySchema = new Schema<ChallengeSummaryDoc>(
  {
    name: { type: String, required: true },
    category: { type: String, required: true },
    status: { type: String, enum: CHALLENGE_STATUSES, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    endedOn: { type: Date, required: true },
    recordedDays: { type: Number, required: true },
    activities: { type: [totalsSchema], default: [] },
  },
  { _id: false },
);

const challengeSchema = new Schema<ChallengeDoc>(
  {
    userId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300 },
    category: { type: String, required: true, trim: true, maxlength: 40 },
    status: { type: String, enum: CHALLENGE_STATUSES, required: true, default: "active" },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    endedOn: { type: Date },
    activities: { type: [activitySchema], default: [] },
    summary: { type: summarySchema },
    historyDeletedAt: { type: Date },
    seriesId: { type: Schema.Types.ObjectId, required: true },
    previousAttemptId: { type: Schema.Types.ObjectId },
  },
  // Two edits at once cannot both pass the checks made on the old version.
  { timestamps: true, optimisticConcurrency: true },
);

challengeSchema.index({ userId: 1, status: 1, updatedAt: -1 });
challengeSchema.index({ userId: 1, seriesId: 1 });
challengeSchema.index({ userId: 1, previousAttemptId: 1 });

export const Challenge = defineModel("Challenge", challengeSchema);
