import { z } from "zod"

const optionalEmail = z
  .string()
  .trim()
  .email("Invalid email format")
  .optional()
  .or(z.literal(""))

export const affiliateProfileSchema = z.object({
  name: z.string().min(1, "Username is required"),
  email: z.string().min(1, "Email is required").email("Invalid email format"),
  paypalEmail: optionalEmail,
  tremendousEmail: optionalEmail,
})

export const userProfileSchema = affiliateProfileSchema.omit({
  paypalEmail: true,
  tremendousEmail: true,
})

export const teamProfileSchema = userProfileSchema
