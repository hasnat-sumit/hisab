import { z } from "zod";

import {
  DOCUMENT_TYPE_VALUES,
  isLinkedCategory,
  LOAN_DIRECTIONS,
  MAX_CHALLENGE_ACTIVITIES,
  MODULE_KEYS,
  normalizeVehicleExpenseType,
  THEME_VALUES,
  TRACKING_TYPES,
  TRANSACTION_TYPES,
  VEHICLE_CATEGORY,
  VEHICLE_TYPE_VALUES,
} from "./constants";
import { addDays, isValidISODate } from "./dates";
import { resolveFuelAmounts } from "./mileage";

// Shared by the browser forms and the API routes, so the rules cannot drift.
// Forms submit numbers as text, while the API accepts text or JSON numbers.

function numberField(requiredMessage: string) {
  return z
    .union([z.number(), z.string()], { error: requiredMessage })
    .refine((value) => String(value).trim() !== "", requiredMessage)
    .transform(Number)
    .pipe(z.number({ error: "Enter a valid number." }));
}

/** A number the user may leave empty, which then comes through as undefined. */
const optionalNumberField = z
  .union([z.number(), z.string()], { error: "Enter a valid number." })
  .optional()
  .transform((value) =>
    value === undefined || String(value).trim() === ""
      ? undefined
      : Number(value),
  )
  .pipe(z.number({ error: "Enter a valid number." }).optional());

const dateField = z
  .string({ error: "Pick a date." })
  .refine(isValidISODate, "Pick a valid date.");

const objectIdField = z
  .string({ error: "Select an item." })
  .regex(/^[a-f\d]{24}$/i, "Select an item.");

function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .transform((value) => value || undefined);
}

const amountField = numberField("Enter an amount.")
  .refine((n) => n > 0, "Amount must be greater than zero.")
  .refine((n) => n <= 1_000_000_000, "That amount is too large.")
  .transform((n) => Math.round(n * 100) / 100);

export const categoryDeleteSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  name: z.string().trim().min(1).max(40),
});

export const vehicleExpenseTypeDeleteSchema = z.object({
  name: z.string().trim().min(1).max(40),
});

export const transactionSchema = z.object({
  type: z.enum(TRANSACTION_TYPES),
  date: dateField,
  category: z
    .string({ error: "Choose a category." })
    .trim()
    .min(1, "Choose a category.")
    .max(40, "Keep the category under 40 characters.")
    .refine(
      (value) => value.toLowerCase() !== VEHICLE_CATEGORY.toLowerCase(),
      "Add vehicle expenses from the Vehicles page, so they link to a vehicle.",
    )
    .refine(
      (value) => !isLinkedCategory(value),
      "Write off a loan from the Loans page, so it links to the loan.",
    ),
  amount: amountField,
  note: optionalText(200),
  recurring: z.boolean().optional(),
});

const personField = z
  .string({ error: "Enter a name." })
  .trim()
  .min(1, "Enter a name.")
  .max(60, "Keep the name under 60 characters.");

export const loanSchema = z.object({
  direction: z.enum(LOAN_DIRECTIONS),
  person: personField,
  amount: amountField,
  date: dateField,
  note: optionalText(200),
});

/** Editing keeps whether the money was lent or borrowed. */
export const loanUpdateSchema = loanSchema.omit({ direction: true });

export const repaymentSchema = z.object({
  amount: amountField,
  date: dateField,
  note: optionalText(200),
});

export const writeOffSchema = z.object({ date: dateField });

export const bikeSchema = z.object({
  name: z
    .string({ error: "Enter a vehicle name." })
    .trim()
    .min(1, "Enter a vehicle name.")
    .max(60, "Keep the name under 60 characters."),
  vehicleType: z
    .enum(VEHICLE_TYPE_VALUES, { error: "Choose a vehicle type." })
    .default("bike"),
  brand: optionalText(60),
  model: optionalText(60),
  registrationNumber: optionalText(40),
  purchaseDate: z
    .union([z.literal(""), dateField])
    .optional()
    .transform((value) => value || undefined),
});

export const vehicleExpenseSchema = z.object({
  bikeId: objectIdField,
  date: dateField,
  expenseType: z
    .string({ error: "Choose an expense type." })
    .trim()
    .min(1, "Choose an expense type.")
    .max(40, "Keep the expense type under 40 characters.")
    .transform(normalizeVehicleExpenseType)
    .refine((value) => value !== "fuel", "Add fuel with the Add Fuel button."),
  amount: amountField,
  note: optionalText(200),
});

export const fuelEntrySchema = z
  .object({
    bikeId: objectIdField,
    date: dateField,
    odometer: numberField("Enter the odometer reading.")
      .refine((n) => n >= 0, "Odometer cannot be negative.")
      .refine((n) => n <= 10_000_000, "That reading is too large."),
    totalCost: optionalNumberField
      .refine((n) => n === undefined || n >= 0, "Cost cannot be negative.")
      .refine(
        (n) => n === undefined || n <= 10_000_000,
        "That cost is too large.",
      ),
    pricePerLiter: optionalNumberField
      .refine((n) => n === undefined || n > 0, "Price must be above zero.")
      .refine(
        (n) => n === undefined || n <= 100_000,
        "That price is too large.",
      ),
    fuelQuantity: optionalNumberField
      .refine(
        (n) => n === undefined || n > 0,
        "Fuel quantity must be greater than zero.",
      )
      .refine((n) => n === undefined || n <= 1000, "That quantity is too large."),
    fullTank: z.boolean().optional(),
    note: optionalText(200),
  })
  .transform((data, context) => {
    const amounts = resolveFuelAmounts(data);
    if (!amounts) {
      context.addIssue({
        code: "custom",
        path: ["totalCost"],
        message: "Enter any two of amount, price per liter and liters.",
      });
      return z.NEVER;
    }
    return { ...data, ...amounts };
  });

const challengeActivitySchema = z
  .object({
    /** Set when editing, so the activity keeps its records. */
    id: objectIdField.optional(),
    name: z
      .string({ error: "Name the activity." })
      .trim()
      .min(1, "Name the activity.")
      .max(60, "Keep the name under 60 characters."),
    trackingType: z.enum(TRACKING_TYPES, { error: "Choose how to track it." }),
    unit: optionalText(30),
    target: optionalNumberField,
    weekdays: z
      .array(z.number().int().min(0).max(6), { error: "Pick at least one day." })
      .min(1, "Pick at least one day.")
      .transform((days) => [...new Set(days)].sort((a, b) => a - b)),
  })
  .transform((activity, context) => {
    if (activity.trackingType === "completionBased") {
      // Done or not has no number to measure, so no target or unit.
      return { ...activity, target: undefined, unit: undefined };
    }
    if (activity.target === undefined || activity.target <= 0) {
      context.addIssue({
        code: "custom",
        path: ["target"],
        message: "Enter a target above zero.",
      });
      return z.NEVER;
    }
    if (activity.target > 1_000_000_000) {
      context.addIssue({ code: "custom", path: ["target"], message: "That target is too large." });
      return z.NEVER;
    }
    return { ...activity, target: Math.round(activity.target * 100) / 100 };
  });

export const CHALLENGE_END_MODES = ["date", "days", "none"] as const;

/** Fields shared by the API and the simple form a challenge is made with. */
const challengeBaseFields = {
  name: z
    .string({ error: "Name the challenge." })
    .trim()
    .min(1, "Name the challenge.")
    .max(60, "Keep the name under 60 characters."),
  category: z
    .string({ error: "Enter a category." })
    .trim()
    .min(1, "Enter a category.")
    .max(40, "Keep the category under 40 characters."),
  startDate: dateField,
  /** An end date, a number of days from the start, or no end at all. */
  endMode: z.enum(CHALLENGE_END_MODES).default("date"),
  endDate: z
    .union([z.literal(""), dateField])
    .optional()
    .transform((value) => value || undefined),
  days: optionalNumberField,
};

type EndFields = {
  startDate: string;
  endMode: (typeof CHALLENGE_END_MODES)[number];
  endDate?: string;
  days?: number;
};

/** Turns "end date / number of days / no end" into one optional end date. */
function resolveChallengeEnd<T extends EndFields>(data: T, context: z.RefinementCtx) {
  let endDate: string | undefined;
  if (data.endMode === "date") {
    if (!data.endDate) {
      context.addIssue({ code: "custom", path: ["endDate"], message: "Pick an end date." });
      return z.NEVER;
    }
    endDate = data.endDate;
  } else if (data.endMode === "days") {
    const days = data.days;
    if (days === undefined || !Number.isInteger(days) || days < 1 || days > 3650) {
      context.addIssue({
        code: "custom",
        path: ["days"],
        message: "Enter a whole number of days, from 1 to 3650.",
      });
      return z.NEVER;
    }
    endDate = addDays(data.startDate, days - 1);
  }
  if (endDate && endDate < data.startDate) {
    context.addIssue({
      code: "custom",
      path: [data.endMode === "days" ? "days" : "endDate"],
      message: "The end must be on or after the start date.",
    });
    return z.NEVER;
  }
  // Sent again as it is, this passes the same checks.
  return {
    ...data,
    endMode: endDate ? ("date" as const) : ("none" as const),
    endDate,
    days: undefined,
  };
}

export const challengeSchema = z
  .object({
    ...challengeBaseFields,
    description: optionalText(300),
    activities: z
      .array(challengeActivitySchema)
      .min(1, "Add at least one activity.")
      .max(MAX_CHALLENGE_ACTIVITIES, `Add at most ${MAX_CHALLENGE_ACTIVITIES} activities.`),
    /** The finished challenge this one tries again. */
    restartOf: objectIdField.optional(),
  })
  .transform(resolveChallengeEnd);

/**
 * The popup: one daily target and its unit. The target is optional here only
 * because it cannot change once progress is recorded; the form requires it otherwise.
 */
export const challengeFormSchema = z
  .object({
    ...challengeBaseFields,
    target: optionalNumberField
      .refine((n) => n === undefined || n > 0, "Enter a target above zero.")
      .refine((n) => n === undefined || n <= 1_000_000_000, "That target is too large.")
      .transform((n) => (n === undefined ? undefined : Math.round(n * 100) / 100)),
    unit: optionalText(30),
  })
  .transform(resolveChallengeEnd);

export const challengeStatusSchema = z.object({
  status: z.enum(["completed", "abandoned"]),
});

/** One day's records, one per activity. An empty value clears that record. */
export const challengeProgressSchema = z.object({
  date: dateField,
  entries: z
    .array(
      z.object({
        activityId: objectIdField,
        value: optionalNumberField
          .refine((n) => n === undefined || n >= 0, "Cannot be negative.")
          .refine((n) => n === undefined || n <= 1_000_000_000, "That number is too large.")
          .transform((n) => (n === undefined ? undefined : Math.round(n * 100) / 100)),
        completed: z.boolean().nullable().optional(),
      }),
    )
    .min(1)
    .max(MAX_CHALLENGE_ACTIVITIES),
});

export const settingsSchema = z.object({
  theme: z.enum(THEME_VALUES).optional(),
  modules: z
    .object(
      Object.fromEntries(
        MODULE_KEYS.map((key) => [key, z.boolean().optional()]),
      ) as Record<(typeof MODULE_KEYS)[number], z.ZodOptional<z.ZodBoolean>>,
    )
    .optional(),
});

export const documentMetaSchema = z.object({
  name: optionalText(100),
  documentType: z.enum(DOCUMENT_TYPE_VALUES, {
    error: "Choose a document type.",
  }),
  bikeId: z
    .union([z.literal(""), objectIdField])
    .optional()
    .transform((value) => value || undefined),
});

export const logInSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const newPassword = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Keep the password under 128 characters.");

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(60),
  email: z.email("Enter a valid email address."),
  password: newPassword,
});

export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(60, "Keep the name under 60 characters."),
});

export const changeEmailSchema = z
  .object({
    newEmail: z
      .string({ error: "Enter a valid email address." })
      .trim()
      .toLowerCase()
      .pipe(z.email("Enter a valid email address.")),
    confirmEmail: z.string({ error: "Type the new email again." }).trim().toLowerCase(),
    currentPassword: z
      .string({ error: "Enter your current password." })
      .min(1, "Enter your current password."),
  })
  .refine((data) => data.newEmail === data.confirmEmail, {
    path: ["confirmEmail"],
    message: "The two emails do not match.",
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword,
});
