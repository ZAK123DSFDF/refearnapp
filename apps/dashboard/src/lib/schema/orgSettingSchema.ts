import { z } from "zod"

export const orgSettingsSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2),
  websiteUrl: z.string().min(2),
  logoUrl: z.string().nullable(),
  description: z.string().max(500).nullable(),
  openGraphUrl: z.string().nullable(),
  supportEmail: z
    .string()
    .email("Invalid email address")
    .optional()
    .or(z.literal("")),
  referralParam: z.enum(["ref", "via", "aff"]),
  cookieLifetimeValue: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid amount"),
  cookieLifetimeUnit: z.enum(["day", "week", "month", "year"]),
  commissionType: z.enum(["PERCENTAGE", "FLAT_FEE"]),
  commissionValue: z.string().regex(/^\d+(\.\d{1,2})?$/, "Invalid amount"),
  commissionDurationValue: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Invalid amount"),
  commissionDurationUnit: z.enum(["day", "week", "month", "year"]),
  currency: z.enum(["USD", "EUR", "GBP", "CAD", "AUD"]),
  attributionModel: z.enum(["FIRST_CLICK", "LAST_CLICK"]),
  isPrivate: z.boolean().default(false),
  programType: z.enum(["open", "invite_only", "application"]).default("open"),
  minimumPayoutThreshold: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Invalid amount")
    .default("0"),
  showBranding: z.boolean().default(true),
  holdPeriodDays: z
    .string()
    .regex(/^\d+$/, "Must be a whole number")
    .refine(
      (v) => Number(v) >= 0 && Number(v) <= 365,
      "Must be between 0 and 365 days"
    )
    .default("45"),
  enabledPayoutProviders: z
    .array(z.enum(["tremendous", "paypal"]))
    .min(1, "Select at least one payout provider")
    .default(["tremendous"]),
  tremendousFeeMode: z
    .enum(["sender_pays", "recipient_pays", "split_50_50"])
    .default("sender_pays"),
})
