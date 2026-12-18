import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  promotionCodes,
  referrals,
  subscriptionExpiration,
  PaymentProvider,
  affiliateClick,
} from "@/db/schema"

export const invoicesByTx = (
  transactionId: string,
  provider: PaymentProvider = "polar"
) =>
  db
    .select()
    .from(affiliateInvoice)
    .where(
      and(
        eq(affiliateInvoice.paymentProvider, provider),
        eq(affiliateInvoice.transactionId, transactionId)
      )
    )

export const invoicesBySub = (
  subscriptionId: string,
  provider: PaymentProvider = "polar"
) =>
  db
    .select()
    .from(affiliateInvoice)
    .where(
      and(
        eq(affiliateInvoice.paymentProvider, provider),
        eq(affiliateInvoice.subscriptionId, subscriptionId)
      )
    )
    .orderBy(affiliateInvoice.createdAt)

export const invoicesByCustomer = (
  customerId: string,
  provider: PaymentProvider = "stripe"
) =>
  db
    .select()
    .from(affiliateInvoice)
    .where(
      and(
        eq(affiliateInvoice.paymentProvider, provider),
        eq(affiliateInvoice.customerId, customerId)
      )
    )
    .orderBy(affiliateInvoice.createdAt)

export const referralsByOrg = (orgId: string) =>
  db.select().from(referrals).where(eq(referrals.organizationId, orgId))

export const expirationBySub = async (subscriptionId: string) => {
  const [row] = await db
    .select()
    .from(subscriptionExpiration)
    .where(eq(subscriptionExpiration.subscriptionId, subscriptionId))
  return row ?? null
}

export const promoByExternalId = async (orgId: string, externalId: string) => {
  const [row] = await db
    .select()
    .from(promotionCodes)
    .where(
      and(
        eq(promotionCodes.organizationId, orgId),
        eq(promotionCodes.externalId, externalId)
      )
    )
  return row ?? null
}

export const promoById = async (id: string) => {
  const [row] = await db
    .select()
    .from(promotionCodes)
    .where(eq(promotionCodes.id, id))
  return row ?? null
}

export const expectCloseTo = (
  actual: Date,
  expected: Date,
  toleranceMs = 120_000
) => {
  const diff = Math.abs(actual.getTime() - expected.getTime())
  if (diff > toleranceMs) {
    throw new Error(
      `Expected ${actual.toISOString()} to be within ${toleranceMs}ms of ${expected.toISOString()} (off by ${diff}ms)`
    )
  }
}

export const clicksByLink = (affiliateLinkId: string) =>
  db
    .select()
    .from(affiliateClick)
    .where(eq(affiliateClick.affiliateLinkId, affiliateLinkId))
    .orderBy(affiliateClick.createdAt)
