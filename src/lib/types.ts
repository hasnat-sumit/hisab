import type {
  ChallengeStatus,
  DocumentType,
  LoanDirection,
  ModuleSettings,
  ThemePreference,
  TrackingType,
  TransactionType,
  VehicleExpenseType,
  VehicleType,
} from "./constants";
import type { FuelReading } from "./mileage";

// Plain objects passed from the server to client components.

export type SessionUser = {
  id: string;
  name: string;
  email: string;
};

export type SettingsDTO = {
  hiddenCategories: Record<TransactionType, string[]>;
  hiddenVehicleExpenseTypes: string[];
  theme: ThemePreference;
  modules: ModuleSettings;
};

export type FuelDetailsDTO = {
  odometer: number;
  liters: number;
  pricePerLiter?: number;
  fullTank?: boolean;
};

export type TransactionDTO = {
  id: string;
  type: TransactionType;
  date: string;
  category: string;
  amount: number;
  note?: string;
  recurring?: boolean;
  bikeId?: string;
  vehicleExpenseType?: VehicleExpenseType;
  fuel?: FuelDetailsDTO;
  /** Set on the expense that records a written-off loan. */
  loanId?: string;
};

export type RepaymentDTO = {
  id: string;
  amount: number;
  date: string;
  note?: string;
};

export type LoanDTO = {
  id: string;
  direction: LoanDirection;
  person: string;
  amount: number;
  date: string;
  note?: string;
  /** Oldest first. */
  repayments: RepaymentDTO[];
  writeOff?: { date: string; amount: number };
};

export type BikeDTO = {
  id: string;
  name: string;
  vehicleType: VehicleType;
  brand?: string;
  model?: string;
  registrationNumber?: string;
  purchaseDate?: string;
  archived: boolean;
};

/** A transaction that belongs to a vehicle. */
export type VehicleExpenseDTO = {
  id: string;
  bikeId: string;
  date: string;
  expenseType: VehicleExpenseType;
  amount: number;
  note?: string;
  fuel?: FuelDetailsDTO;
};

export type FuelEntryDTO = FuelReading & {
  bikeId: string;
  note?: string;
};

export type ChallengeActivityDTO = {
  id: string;
  name: string;
  trackingType: TrackingType;
  /** What the numbers count, such as "push-ups" or "pages". */
  unit?: string;
  /** Per day for a daily target, for the whole challenge for a total target. */
  target?: number;
  /** Days of the week it is scheduled on, 0 for Sunday. */
  weekdays: number[];
};

/** One activity's figures, kept when a challenge ends. Percentages are derived. */
export type ActivityTotalsDTO = {
  activityId: string;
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
  /** What the actual total is measured against; absent for done-or-not. */
  targetTotal?: number;
};

export type ChallengeSummaryDTO = {
  name: string;
  category: string;
  status: ChallengeStatus;
  startDate: string;
  endDate?: string;
  endedOn: string;
  /** Days with at least one activity recorded. */
  recordedDays: number;
  activities: ActivityTotalsDTO[];
};

export type ChallengeDTO = {
  id: string;
  name: string;
  description?: string;
  category: string;
  /** Includes a challenge whose end date has passed, which counts as completed. */
  status: ChallengeStatus;
  startDate: string;
  /** Absent for a challenge with no end date. */
  endDate?: string;
  /** The day it was completed or abandoned. */
  endedOn?: string;
  activities: ChallengeActivityDTO[];
  summary?: ChallengeSummaryDTO;
  /** The day-by-day records were deleted, so only the summary remains. */
  historyDeleted: boolean;
  seriesId: string;
  previousAttemptId?: string;
  createdAt: string;
};

/** One activity's record for one day. No record at all means unrecorded. */
export type ChallengeProgressDTO = {
  activityId: string;
  date: string;
  /** For daily and total targets; 0 is a real record. */
  value?: number;
  /** For done-or-not activities: true for done, false for not done. */
  completed?: boolean;
};

export type DocumentDTO = {
  id: string;
  name: string;
  documentType: DocumentType;
  bikeName?: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
};
