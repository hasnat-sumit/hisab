import "server-only";

import mongoose, { type ClientSession, type HydratedDocument, Types } from "mongoose";
import { cache } from "react";

import { ApiError, isObjectId, notFound } from "../api";
import { buildSummary, effectiveEndedOn, effectiveStatus } from "../challenges";
import { connectDB } from "../db";
import { today, toDate, toISODate } from "../dates";
import {
  Challenge,
  type ChallengeDoc,
  type ChallengeSummaryDoc,
} from "../models/challenge";
import { ChallengeProgress } from "../models/challenge-progress";
import type {
  ChallengeDTO,
  ChallengeProgressDTO,
  ChallengeSummaryDTO,
} from "../types";

type Id = Types.ObjectId;

type LeanChallenge = Omit<ChallengeDoc, "activities" | "seriesId" | "previousAttemptId"> & {
  _id: Id;
  seriesId: Id;
  previousAttemptId?: Id | null;
  activities: {
    _id: Id;
    name: string;
    trackingType: ChallengeDoc["activities"][number]["trackingType"];
    unit?: string;
    target?: number;
    weekdays: number[];
  }[];
  summary?: Omit<ChallengeSummaryDoc, "activities"> & {
    activities: (Omit<ChallengeSummaryDoc["activities"][number], "activityId"> & {
      activityId: Id;
    })[];
  };
};

type LeanProgress = {
  activityId: Id;
  date: Date;
  value?: number | null;
  completed?: boolean | null;
};

function toSummaryDTO(summary: NonNullable<LeanChallenge["summary"]>): ChallengeSummaryDTO {
  return {
    name: summary.name,
    category: summary.category,
    status: summary.status,
    startDate: toISODate(summary.startDate),
    endDate: summary.endDate ? toISODate(summary.endDate) : undefined,
    endedOn: toISODate(summary.endedOn),
    recordedDays: summary.recordedDays,
    activities: summary.activities.map((activity) => ({
      activityId: activity.activityId.toString(),
      name: activity.name,
      trackingType: activity.trackingType,
      unit: activity.unit ?? undefined,
      target: activity.target ?? undefined,
      weekdays: [...(activity.weekdays ?? [])],
      scheduledDays: activity.scheduledDays,
      recordedDays: activity.recordedDays,
      completedDays: activity.completedDays,
      notCompletedDays: activity.notCompletedDays,
      actualTotal: activity.actualTotal,
      targetTotal: activity.targetTotal ?? undefined,
    })),
  };
}

function toSummaryDoc(summary: ChallengeSummaryDTO): ChallengeSummaryDoc {
  return {
    name: summary.name,
    category: summary.category,
    status: summary.status,
    startDate: toDate(summary.startDate),
    endDate: summary.endDate ? toDate(summary.endDate) : undefined,
    endedOn: toDate(summary.endedOn),
    recordedDays: summary.recordedDays,
    activities: summary.activities.map((activity) => ({
      ...activity,
      activityId: new Types.ObjectId(activity.activityId),
    })),
  };
}

/** As stored, except that a challenge past its end date counts as completed. */
export function toChallengeDTO(doc: LeanChallenge, now: string = today()): ChallengeDTO {
  const dated = {
    status: doc.status,
    startDate: toISODate(doc.startDate),
    endDate: doc.endDate ? toISODate(doc.endDate) : undefined,
    endedOn: doc.endedOn ? toISODate(doc.endedOn) : undefined,
  };
  return {
    id: doc._id.toString(),
    name: doc.name,
    description: doc.description ?? undefined,
    category: doc.category,
    ...dated,
    status: effectiveStatus(dated, now),
    endedOn: effectiveEndedOn(dated, now),
    activities: doc.activities.map((activity) => ({
      id: activity._id.toString(),
      name: activity.name,
      trackingType: activity.trackingType,
      unit: activity.unit ?? undefined,
      target: activity.target ?? undefined,
      weekdays: [...activity.weekdays],
    })),
    summary: doc.summary ? toSummaryDTO(doc.summary) : undefined,
    historyDeleted: Boolean(doc.historyDeletedAt),
    seriesId: doc.seriesId.toString(),
    previousAttemptId: doc.previousAttemptId?.toString(),
    createdAt: doc.createdAt.toISOString(),
  };
}

function toProgressDTO(doc: LeanProgress): ChallengeProgressDTO {
  return {
    activityId: doc.activityId.toString(),
    date: toISODate(doc.date),
    value: doc.value ?? undefined,
    completed: doc.completed ?? undefined,
  };
}

export type ChallengeDocument = HydratedDocument<ChallengeDoc>;

export function challengeDTOOf(challenge: ChallengeDocument): ChallengeDTO {
  return toChallengeDTO(challenge.toObject() as unknown as LeanChallenge);
}

async function progressOf(
  challengeId: Types.ObjectId,
  userId: string,
  session?: ClientSession,
): Promise<ChallengeProgressDTO[]> {
  const docs = await ChallengeProgress.find({ userId, challengeId })
    .select({ activityId: 1, date: 1, value: 1, completed: 1 })
    .sort({ date: 1 })
    .session(session ?? null)
    .lean<LeanProgress[]>();
  return docs.map(toProgressDTO);
}

/** Recalculates the kept summary of a challenge that has ended. */
export async function refreshSummary(
  challenge: ChallengeDocument,
  session: ClientSession,
): Promise<void> {
  if (challenge.status === "active" || !challenge.endedOn) return;
  // With no daily records left, the summary is the only source, so it stays.
  if (challenge.historyDeletedAt) return;
  const entries = await progressOf(challenge._id, challenge.userId, session);
  const dto = challengeDTOOf(challenge);
  challenge.summary = toSummaryDoc(
    buildSummary(dto, entries, challenge.status, toISODate(challenge.endedOn)),
  );
}

/** Ends a challenge, keeping a summary of how it went. */
export async function endChallenge(
  challenge: ChallengeDocument,
  status: "completed" | "abandoned",
  endedOn: string,
  session: ClientSession,
): Promise<void> {
  challenge.status = status;
  challenge.endedOn = toDate(endedOn);
  await refreshSummary(challenge, session);
}

function isVersionError(error: unknown): boolean {
  return error instanceof mongoose.Error.VersionError;
}

/**
 * Runs a change to one of the user's challenges in a transaction. A challenge
 * past its end date is first saved as completed. The challenge is always
 * saved again, so a change that raced with another fails instead of mixing.
 */
export async function changeChallenge<T>(
  id: string,
  userId: string,
  change: (challenge: ChallengeDocument, session: ClientSession) => Promise<T>,
): Promise<T> {
  if (!isObjectId(id)) throw notFound("Challenge");
  try {
    return await mongoose.connection.transaction(async (session) => {
      const challenge = await Challenge.findOne({ _id: id, userId }).session(session);
      if (!challenge) throw notFound("Challenge");

      const dto = challengeDTOOf(challenge);
      if (challenge.status === "active" && dto.status === "completed" && dto.endDate) {
        await endChallenge(challenge, "completed", dto.endDate, session);
      }

      const result = await change(challenge, session);
      if (!challenge.$isDeleted()) {
        challenge.updatedAt = new Date();
        await challenge.save({ session });
      }
      return result;
    });
  } catch (error) {
    if (isVersionError(error)) {
      throw new ApiError(409, "This challenge was just changed somewhere else. Reload and try again.");
    }
    throw error;
  }
}

/** Whether any day has been recorded for this challenge. */
export async function hasProgress(
  challengeId: Types.ObjectId,
  userId: string,
  session: ClientSession,
): Promise<{ first?: string; last?: string }> {
  const [first, last] = await Promise.all(
    [1, -1].map((order) =>
      ChallengeProgress.findOne({ userId, challengeId })
        .sort({ date: order as 1 | -1 })
        .select({ date: 1 })
        .session(session)
        .lean<{ date: Date } | null>(),
    ),
  );
  return {
    first: first ? toISODate(first.date) : undefined,
    last: last ? toISODate(last.date) : undefined,
  };
}

/** Deletes one attempt and its records. Other attempts in its series stay. */
export async function deleteChallenge(id: string, userId: string): Promise<void> {
  if (!isObjectId(id)) throw notFound("Challenge");
  await mongoose.connection.transaction(async (session) => {
    const challenge = await Challenge.findOne({ _id: id, userId })
      .select({ _id: 1 })
      .session(session)
      .lean();
    if (!challenge) throw notFound("Challenge");
    await ChallengeProgress.deleteMany({ userId, challengeId: challenge._id }, { session });
    await Challenge.deleteOne({ _id: challenge._id, userId }, { session });
    // An attempt that restarted this one keeps its series, but not the link.
    await Challenge.updateMany(
      { userId, previousAttemptId: challenge._id },
      { $unset: { previousAttemptId: 1 } },
      { session },
    );
  });
}

/** A finished challenge to restart, checked to belong to the user. */
export async function findRestartSource(
  id: string,
  userId: string,
): Promise<{ _id: Types.ObjectId; seriesId: Types.ObjectId }> {
  const source = await Challenge.findOne({ _id: id, userId })
    .select({ seriesId: 1, status: 1, startDate: 1, endDate: 1, endedOn: 1 })
    .lean();
  if (!source) throw notFound("Challenge");
  const status = effectiveStatus(
    {
      status: source.status,
      startDate: toISODate(source.startDate),
      endDate: source.endDate ? toISODate(source.endDate) : undefined,
    },
    today(),
  );
  if (status === "active") {
    throw new ApiError(409, "Finish or abandon this challenge before restarting it.");
  }
  return { _id: source._id, seriesId: source.seriesId };
}

export type ChallengeList = {
  challenges: ChallengeDTO[];
  /** Records of challenges still running, by challenge id. */
  entries: Record<string, ChallengeProgressDTO[]>;
};

/** Every challenge, newest first, with the records needed for running ones. */
export const getChallenges = cache(async (userId: string): Promise<ChallengeList> => {
  await connectDB();
  const docs = await Challenge.find({ userId })
    .sort({ startDate: -1, createdAt: -1 })
    .lean<LeanChallenge[]>();
  const now = today();
  const challenges = docs.map((doc) => toChallengeDTO(doc, now));

  // Ended challenges have a kept summary; the others are worked out live.
  const live = docs.filter((doc) => !doc.summary).map((doc) => doc._id);
  const entries: Record<string, ChallengeProgressDTO[]> = {};
  if (live.length > 0) {
    const progress = await ChallengeProgress.find({ userId, challengeId: { $in: live } })
      .select({ challengeId: 1, activityId: 1, date: 1, value: 1, completed: 1 })
      .lean<(LeanProgress & { challengeId: Id })[]>();
    for (const doc of progress) {
      (entries[doc.challengeId.toString()] ??= []).push(toProgressDTO(doc));
    }
  }
  return { challenges, entries };
});

export type ChallengeAttempt = {
  id: string;
  startDate: string;
  status: ChallengeDTO["status"];
  endedOn?: string;
};

export type ChallengeDetail = {
  challenge: ChallengeDTO;
  entries: ChallengeProgressDTO[];
  /** Every attempt in the same series, this one included, oldest first. */
  attempts: ChallengeAttempt[];
};

/** One challenge with all its daily records, or null if it is not the user's. */
export const getChallengeDetail = cache(
  async (userId: string, id: string): Promise<ChallengeDetail | null> => {
    if (!isObjectId(id)) return null;
    await connectDB();
    const doc = await Challenge.findOne({ _id: id, userId }).lean<LeanChallenge | null>();
    if (!doc) return null;
    const now = today();
    const [entries, series] = await Promise.all([
      progressOf(doc._id as Types.ObjectId, userId),
      Challenge.find({ userId, seriesId: doc.seriesId })
        .select({ status: 1, startDate: 1, endDate: 1, endedOn: 1, createdAt: 1 })
        .sort({ startDate: 1, createdAt: 1 })
        .lean<Pick<LeanChallenge, "_id" | "status" | "startDate" | "endDate" | "endedOn">[]>(),
    ]);
    const attempts = series.map((attempt) => {
      const dated = {
        status: attempt.status,
        startDate: toISODate(attempt.startDate),
        endDate: attempt.endDate ? toISODate(attempt.endDate) : undefined,
        endedOn: attempt.endedOn ? toISODate(attempt.endedOn) : undefined,
      };
      return {
        id: attempt._id.toString(),
        startDate: dated.startDate,
        status: effectiveStatus(dated, now),
        endedOn: effectiveEndedOn(dated, now),
      };
    });
    return { challenge: toChallengeDTO(doc, now), entries, attempts };
  },
);
