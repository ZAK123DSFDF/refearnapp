import "server-only"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  Currency,
  organization,
  organizationPaypalAccount,
  organizationTremendousAccount,
  PayoutProvider,
  TremendousFeeMode,
} from "@/db/schema"
import { AppError } from "@/lib/exceptions"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import { getInFlightAffiliateIds } from "@/lib/server/payout/getInFlightAffiliateIds"

export interface PayoutPreviewItem {
  affiliateId: string
  name: string | null
  email: string
  recipientEmail: string
  amount: number
  baseEligible: number
  currency: Currency
}

export interface PayoutPreview {
  provider: PayoutProvider
  environment: "sandbox" | "production"
  currency: Currency
  totalAmount: number
  totalBaseEligible: number
  recipientCount: number
  skippedInFlightCount: number
  minimumPayoutThreshold: number
  holdPeriodDays: number
  tremendousFeeMode: TremendousFeeMode
  items: PayoutPreviewItem[]
}

export async function getPayoutPreview(
  orgId: string,
  provider: PayoutProvider
): Promise<PayoutPreview> {
  const [org, tremendousAccount, paypalAccount] = await Promise.all([
    db.query.organization.findFirst({ where: eq(organization.id, orgId) }),
    provider === "tremendous"
      ? db.query.organizationTremendousAccount.findFirst({
          where: eq(organizationTremendousAccount.orgId, orgId),
        })
      : Promise.resolve(null),
    provider === "paypal"
      ? db.query.organizationPaypalAccount.findFirst({
          where: eq(organizationPaypalAccount.orgId, orgId),
        })
      : Promise.resolve(null),
  ])

  if (!org) {
    throw new AppError({ status: 404, toast: "Organization not found." })
  }

  let environment: "sandbox" | "production" = "sandbox"

  if (provider === "tremendous") {
    if (!tremendousAccount) {
      throw new AppError({
        status: 404,
        toast: "Tremendous account is not connected.",
      })
    }
    if (!tremendousAccount.campaignId) {
      throw new AppError({
        status: 400,
        toast: "Select a Tremendous campaign in Settings first.",
      })
    }
    environment = tremendousAccount.environment
  } else {
    if (!paypalAccount) {
      throw new AppError({
        status: 404,
        toast: "PayPal API account is not connected.",
      })
    }
    environment = paypalAccount.environment
  }

  const currency = org.currency as Currency
  const minimumPayoutThreshold = Number(org.minimumPayoutThreshold ?? 0)
  const basePreview = {
    provider,
    environment,
    currency,
    minimumPayoutThreshold,
    holdPeriodDays: org.holdPeriodDays,
    tremendousFeeMode: org.tremendousFeeMode,
  }

  let exportRows: any[] = []
  let skippedInFlightCount = 0

  try {
    const res = await getAffiliatePayoutData(
      "EXPORT",
      {
        domain: org.websiteUrl,
        param: org.referralParam,
        currency: org.currency,
        minimumPayoutThreshold: org.minimumPayoutThreshold,
        holdPeriodDays: org.holdPeriodDays,
        enabledPayoutProviders: org.enabledPayoutProviders,
        tremendousFeeMode: org.tremendousFeeMode,
        userId: org.userId,
        email: org.supportEmail ?? "",
      },
      org.id,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      provider
    )

    if (res.ok && res.data.mode === "EXPORT") {
      const beforeCount = res.data.rows.length
      const inFlightIds = await getInFlightAffiliateIds(orgId)
      exportRows = res.data.rows.filter((row) => !inFlightIds.has(row.id))
      skippedInFlightCount = beforeCount - exportRows.length
    }
  } catch (err: any) {
    // getAffiliatePayoutData throws 400 when 0 affiliates meet eligibility rules
    if (err?.status === 400) {
      return {
        ...basePreview,
        totalAmount: 0,
        totalBaseEligible: 0,
        recipientCount: 0,
        skippedInFlightCount: 0,
        items: [],
      }
    }
    throw err
  }

  const items: PayoutPreviewItem[] = exportRows.map((row) => {
    const amount = Number(Number(row.unpaid ?? 0).toFixed(2))
    const baseEligible = Number(
      Number(row.eligibleUnpaid ?? row.unpaid ?? 0).toFixed(2)
    )
    const recipientEmail = String(
      provider === "tremendous" ? row.tremendousEmail : row.paypalEmail
    )
      .trim()
      .toLowerCase()

    return {
      affiliateId: row.id as string,
      name: (row.name as string | null) ?? null,
      email: String(row.email ?? ""),
      recipientEmail,
      amount,
      baseEligible,
      currency,
    }
  })

  const totalAmount = Number(
    items.reduce((sum, item) => sum + item.amount, 0).toFixed(2)
  )
  const totalBaseEligible = Number(
    items.reduce((sum, item) => sum + item.baseEligible, 0).toFixed(2)
  )

  return {
    ...basePreview,
    totalAmount,
    totalBaseEligible,
    recipientCount: items.length,
    skippedInFlightCount,
    items,
  }
}
