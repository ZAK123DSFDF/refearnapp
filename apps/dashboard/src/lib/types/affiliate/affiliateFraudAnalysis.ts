import { CommissionStatus, PaymentProvider } from "@/db/schema"

export type FraudCheckKey = "self_referral_email" | "high_velocity" | "ip_match"

export interface FraudCheckBreakdown {
  key: FraudCheckKey
  label: string
  weight: number
  triggeredCount: number
  percentage: number
}

export interface AffiliateAnalysisInvoice {
  id: string
  paymentProvider: PaymentProvider
  transactionId: string | null
  customerId: string
  amount: number
  commission: number
  paidAmount: number
  unpaidAmount: number
  reason: string
  status: CommissionStatus
  suspicionScore: number
  suspicionReasons: string[]
  buyerEmail: string | null
  buyerIp: string | null
  holdUntil: string | null
  refundedAt: string | null
  createdAt: string
}

export interface AffiliateFraudAnalysis {
  affiliate: {
    id: string
    name: string
    email: string
    paypalEmail: string | null
    signupIp: string | null
    status: string
  }
  summary: {
    overallScore: number
    avgScore: number
    totalInvoices: number
    flaggedCount: number
    pendingCount: number
    approvedCount: number
    rejectedCount: number
    paidCount: number
    heldCount: number
  }
  checks: FraudCheckBreakdown[]
  invoices: AffiliateAnalysisInvoice[]
}
