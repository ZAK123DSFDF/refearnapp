import type { Currency, PayoutProvider } from "@/db/schema"

export interface CreatePayoutItemInput {
  affiliateId: string
  amount: number
  currency: Currency
}

export interface CreatePayoutInput {
  orgId: string
  affiliateIds: string[]
  isUnpaid: boolean
  months: { year: number; month?: number }[]
  provider: PayoutProvider
  items?: CreatePayoutItemInput[]
}
