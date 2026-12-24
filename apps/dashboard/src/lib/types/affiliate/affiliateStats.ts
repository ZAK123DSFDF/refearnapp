import type {
  Currency,
  PayoutProvider,
  PayoutVerificationStatus,
} from "@/db/schema"

export interface AffiliateStats {
  id: string
  name?: string | null
  email: string
  visitors: number
  sales: number
  commission: number
  paid: number
  unpaid: number
  eligibleUnpaid?: number
  heldUnpaid?: number
  flaggedUnpaid?: number
  maxSuspicionScore?: number
  avgSuspicionScore?: number
  flaggedCount?: number
  links: string[]
  clickToSignupRate: number
  signupToPaidRate: number
  signups: number
  currency: string
}

export interface AffiliatePayout extends Omit<
  AffiliateStats,
  "clickToSignupRate" | "signupToPaidRate"
> {
  paypalEmail?: string | null
  tremendousEmail?: string | null
}

export interface AffiliateBasePayout extends Omit<AffiliateStats, "currency"> {
  paypalEmail?: string | null
  tremendousEmail?: string | null
}

export interface PayoutRecordRow {
  id: string
  refId: string | null
  affiliateId: string
  affiliateName: string | null
  affiliateEmail: string
  provider: PayoutProvider
  amount: number
  currency: Currency
  verificationStatus: PayoutVerificationStatus
  paidAt: string | Date | null
  verifiedAt: string | Date | null
  failureReason: string | null
  createdAt: string | Date
}
