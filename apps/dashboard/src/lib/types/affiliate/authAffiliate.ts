import type { affiliate, PayoutProvider } from "@/db/schema"

export type SafeAffiliateData = Omit<
  typeof affiliate.$inferSelect,
  "password"
> & {
  paypalEmail: string | null
  tremendousEmail: string | null
  enabledPayoutProviders: PayoutProvider[]
}
export type SafeAffiliateWithCapabilities = SafeAffiliateData & {
  canChangeEmail: boolean
  canChangePassword: boolean
}
