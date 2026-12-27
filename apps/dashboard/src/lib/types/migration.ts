import type {
  AffiliateInvoiceReason,
  AffiliateStatus,
  CommissionStatus,
  Currency,
  DurationUnit,
  PaymentProvider,
  ProgramType,
  ValueType,
} from "@/db/schema"

export type MigrationProvider = "rewardful" | "tolt" | "firstpromoter"

export interface MigrationWarning {
  scope:
    | "campaign"
    | "affiliate"
    | "link"
    | "coupon"
    | "referral"
    | "commission"
    | "payout"
  message: string
  externalId?: string
}

export interface NormalizedCampaign {
  externalId: string
  name: string
  url: string | null
  isDefault: boolean
  programType: ProgramType
  commissionType: ValueType
  commissionValue: string
  commissionDurationValue: number
  commissionDurationUnit: DurationUnit
  cookieLifetimeValue: number
  cookieLifetimeUnit: DurationUnit
  minimumPayoutThreshold: string
  holdPeriodDays: number
  currency: Currency
  stripeCouponId: string | null
  visitors: number
  leads: number
  conversions: number
  affiliatesCount: number
}

export interface NormalizedAffiliateLink {
  externalId: string
  affiliateExternalId: string
  token: string
  url: string | null
  visitors: number
  leads: number
  conversions: number
}

export interface NormalizedAffiliate {
  externalId: string
  name: string
  email: string
  status: AffiliateStatus
  paypalEmail: string | null
  wiseEmail: string | null
  websiteUrl?: string | null
  onboardingCompleted?: boolean
  campaignExternalId: string | null
  createdAt: Date
  links: NormalizedAffiliateLink[]
}

export interface NormalizedCoupon {
  externalId: string
  stripeCouponId: string | null
  code: string
  provider: PaymentProvider
  isActive: boolean
  affiliateExternalId: string | null
  discountType?: ValueType
  discountValue?: string
  durationValue?: number
  durationUnit?: DurationUnit
}

export interface NormalizedReferral {
  externalId: string
  affiliateExternalId: string | null
  affiliateEmail: string | null
  linkToken: string | null
  signupEmail: string | null
  customerId: string | null
  state: "visitor" | "lead" | "conversion"
  signedAt: Date
  convertedAt: Date | null
}

export interface NormalizedCommission {
  externalId: string
  saleExternalId: string | null
  transactionId: string
  subscriptionId?: string | null
  paymentProvider: PaymentProvider
  customerId: string
  buyerEmail: string | null
  affiliateExternalId: string | null
  affiliateEmail: string | null
  linkToken: string | null
  referralExternalId: string | null
  amount: string
  currency: Currency
  rawAmount: string
  rawCurrency: string
  commission: string
  status: CommissionStatus
  reason: AffiliateInvoiceReason
  holdUntil: Date | null
  paidAt: Date | null
  refundedAt: Date | null
  createdAt: Date
}

export interface NormalizedPayout {
  externalId: string
  affiliateExternalId: string | null
  affiliateEmail: string | null
  amount: string
  currency: Currency
  state: "pending" | "due" | "processing" | "paid"
  paidAt: Date | null
  createdAt: Date
}

export interface NormalizedMigrationData {
  provider: MigrationProvider
  campaigns: NormalizedCampaign[]
  affiliates: NormalizedAffiliate[]
  links: NormalizedAffiliateLink[]
  coupons: NormalizedCoupon[]
  referrals: NormalizedReferral[]
  commissions: NormalizedCommission[]
  payouts: NormalizedPayout[]
  warnings: MigrationWarning[]
}

export interface MigrationImportOptions {
  campaignExternalId?: string
  applyCampaignSettings: boolean
  importVisitorsAsClicks: boolean
  importCoupons: boolean
  importReferrals: boolean
  importCommissions: boolean
  importPaidPayouts: boolean
  updateExistingAffiliates: boolean
}

export interface MigrationPreview {
  provider: MigrationProvider
  campaigns: NormalizedCampaign[]
  counts: {
    campaigns: number
    affiliates: number
    links: number
    coupons: number
    referrals: number
    commissions: number
    paidPayouts: number
    totalVisitors: number
    wiseEmailCount: number
  }
  warnings: MigrationWarning[]
}

export interface MigrationResult {
  provider: MigrationProvider
  appliedCampaignSettings: boolean
  stats: {
    affiliatesCreated: number
    affiliatesUpdated: number
    affiliatesSkipped: number
    payoutMethodsUpserted: number
    linksCreated: number
    linksReused: number
    linksRenamedOnCollision: number
    linksSyncedToRedis: number
    visitorClicksInserted: number
    couponsCreated: number
    couponsSkipped: number
    referralsCreated: number
    referralsUpdated: number
    commissionsCreated: number
    commissionsSkipped: number
    payoutsCreated: number
    payoutsSkipped: number
  }
  warnings: MigrationWarning[]
}

export interface MigrationDomainContext {
  orgId: string
  orgName: string
  websiteUrl: string
  referralParam: string
  isSelfHosted: boolean
  appDomain: string
  baseUrl: string
  trackingScriptUrl: string
  trackingWorkerBaseUrl: string
  vpsIp: string
  cnameTarget: string
  domains: {
    id: string
    domainName: string
    type: "DEFAULT" | "CUSTOM_DOMAIN" | "CUSTOM_SUBDOMAIN"
    isPrimary: boolean
    isActive: boolean
    isVerified: boolean
    dnsStatus: "Pending" | "Verified" | "Failed"
  }[]
  primaryDomain: string | null
  affiliatePortalUrl: string
}
