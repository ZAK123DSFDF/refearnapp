import { NextResponse } from "next/server"
import { db } from "@/db/drizzle"
import { affiliateInvoice, subscriptionExpiration } from "@/db/schema"
import { eq } from "drizzle-orm"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { decrypt } from "@/lib/server/encryption"
import { getPolarAccount } from "@/lib/server/polar/getPolarAccount"
import { verifyPolarWebhook } from "@/lib/server/polar/verifyPolarWebhook"
import {
  calcCommission,
  resolvePolarAttribution,
} from "@/lib/server/polar/resolvePolarAttribution"
import { handleSubscriptionExpiration } from "@/lib/server/organization/handleSubscriptionExpiration"
import { getSubscriptionExpiration } from "@/services/getSubscriptionExpiration"
import { notifyAffiliateSale } from "@/services/notifyAffiliateSale"
import { calculateExpirationDate } from "@/util/CalculateExpiration"
import { convertToUSD } from "@/util/CurrencyConvert"
import { ExchangeRate } from "@/util/ExchangeRate"
import { getCurrencyDecimals } from "@/util/CurrencyDecimal"
import { safeFormatAmount } from "@/util/SafeParse"
import { updatePromoStats } from "@/util/updatePromoStats"
import { convertPolarReferral } from "@/util/convertPolarReferral"
import {
  softDeletePolarDiscount,
  upsertPolarDiscount,
} from "@/lib/server/polar/syncPolarDiscounts"
import { redis } from "@/lib/redis"
import { evaluateFraud } from "@/lib/server/fraud/evaluateFraud"

type Params = { orgId: string }

// The payload is read as raw JSON (snake_case) for the API version pinned in
// util/integration/polar/constants.ts, so SDK model changes can't break parsing.
type PolarEvent = { type: string; data: any }

export const POST = handleRoute<Params>(
  "Polar Affiliate Webhook",
  async (req, { orgId }) => {
    const rawBody = await req.text()

    const account = await getPolarAccount(orgId)
    if (!account) {
      throw new AppError({
        error: "ACCOUNT_NOT_FOUND",
        toast: "Polar account not configured for this org",
        status: 404,
      })
    }

    let secret: string
    try {
      secret = decrypt(account.encryptedWebhookSecret)
    } catch {
      throw new AppError({
        error: "SECRET_UNREADABLE",
        toast: "Stored webhook secret could not be decrypted",
        status: 500,
      })
    }

    if (!verifyPolarWebhook(rawBody, req.headers, secret)) {
      throw new AppError({
        error: "INVALID_SIGNATURE",
        toast: "Signature verification failed",
        status: 403,
      })
    }

    const event = JSON.parse(rawBody) as PolarEvent

    switch (event.type) {
      case "order.paid":
        await handleOrderPaid(orgId, event.data)
        break
      case "order.created":
        await handleOrderCreated(orgId, event.data)
        break
      case "order.refunded":
        await handleOrderRefunded(orgId, event.data)
        break
      case "subscription.created":
        await handleSubscriptionCreated(orgId, event.data)
        break
      case "discount.created":
      case "discount.updated":
        await upsertPolarDiscount(orgId, event.data)
        break
      case "discount.deleted":
        await softDeletePolarDiscount(orgId, event.data?.id)
        break
      // any other event: acknowledge so Polar doesn't retry
    }

    return NextResponse.json({ received: true, ok: true }, { status: 200 })
  }
)

const findPolarInvoice = (transactionId: string) =>
  db.query.affiliateInvoice.findFirst({
    where: (t, { eq, and }) =>
      and(eq(t.paymentProvider, "polar"), eq(t.transactionId, transactionId)),
  })

// ─────────────────────────── order.paid ───────────────────────────
async function handleOrderPaid(orgId: string, order: any) {
  if (!order?.id) return

  // Net = after discounts, before tax. Polar amounts are in minor units (cents).
  const netCents = Number(order.net_amount ?? 0)
  if (netCents < 0) return handleOrderCredit(orgId, order)
  if (!(netCents > 0)) return // free / 100% discount / trial order

  const customerId: string | undefined = order.customer_id ?? order.customer?.id
  if (!customerId) {
    console.warn("Polar order without customer id:", order.id)
    return
  }

  // Idempotency: Polar retries failed deliveries
  if (await findPolarInvoice(order.id)) return

  const attribution = await resolvePolarAttribution(orgId, {
    metadata: order.metadata,
    subscriptionMetadata: order.subscription?.metadata,
    discountId: order.discount_id,
    subscriptionId: order.subscription_id,
  })
  if (!attribution) return

  const subscriptionId: string | null = order.subscription_id ?? null

  // Commission window (e.g. "first 3 months")
  if (subscriptionId) {
    const exp = await getSubscriptionExpiration(subscriptionId)
    const orderDate = order.created_at ? new Date(order.created_at) : new Date()
    if (exp && orderDate > exp.expirationDate) {
      console.log(
        `Skipping commission for expired subscription: ${subscriptionId}`
      )
      return
    }
    if (!exp) {
      await handleSubscriptionExpiration(
        subscriptionId,
        attribution.organization,
        attribution.promo,
        0
      )
    }
  }

  const rawCurrency = String(order.currency ?? "usd").toUpperCase()
  const rawAmount = safeFormatAmount(netCents)
  const { amount: amountUSD } = await convertToUSD(
    netCents,
    rawCurrency,
    getCurrencyDecimals(rawCurrency)
  )

  const commission = calcCommission(
    parseFloat(amountUSD),
    attribution.commissionType,
    attribution.commissionValue
  )

  // A trial's first paid order has billing_reason "subscription_cycle", so the
  // billing reason alone can't tell a first payment from a renewal.
  const isFirstInvoice = subscriptionId
    ? !(await db.query.affiliateInvoice.findFirst({
        where: (t, { eq, and }) =>
          and(
            eq(t.paymentProvider, "polar"),
            eq(t.subscriptionId, subscriptionId)
          ),
      }))
    : true

  const reason: "one_time" | "subscription_create" | "subscription_update" =
    !subscriptionId
      ? "one_time"
      : isFirstInvoice
        ? "subscription_create"
        : "subscription_update"

  const isRenewal = reason === "subscription_update"
  const buyerEmail = attribution.email ?? order.customer?.email ?? null

  const fraud = await evaluateFraud({
    orgId,
    affiliateId: attribution.affiliateId,
    buyerEmail,
    buyerIp: attribution.buyerIp,
    holdPeriodDays: attribution.organization.holdPeriodDays,
    isRenewal,
  })

  const [created] = await db
    .insert(affiliateInvoice)
    .values({
      paymentProvider: "polar",
      transactionId: order.id,
      subscriptionId,
      customerId,
      amount: amountUSD.toString(),
      currency: "USD",
      rawAmount,
      rawCurrency,
      commission: commission.toFixed(2),
      paidAmount: "0.00",
      unpaidAmount: commission.toFixed(2),
      promotionCodeId: attribution.promo?.id ?? null,
      affiliateLinkId: attribution.linkId,
      reason,
      status: fraud.status,
      suspicionScore: fraud.suspicionScore,
      suspicionReasons: fraud.suspicionReasons,
      holdUntil: fraud.holdUntil,
      buyerEmail: fraud.buyerEmail,
      buyerIp: fraud.buyerIp,
    })
    .onConflictDoNothing()
    .returning({ id: affiliateInvoice.id })

  // Another delivery of this order won the race. It handles the referral, promo stats and emails.
  if (!created) return

  // Only the first invoice converts the referral; renewals must not create another row
  if (isFirstInvoice) {
    await convertPolarReferral({
      email: attribution.email ?? order.customer?.email,
      customerId,
      affiliateId: attribution.affiliateId,
      organizationId: orgId,
      affiliateLinkId: attribution.linkId,
      promotionCodeId: attribution.promo?.id ?? null,
      amount: amountUSD.toString(),
      commission,
    })
  }

  if (attribution.promo) {
    await updatePromoStats(attribution.promo.id, amountUSD)
  }

  if (commission > 0) {
    const orgCurrency = attribution.organization.currency ?? "USD"
    const rate = await ExchangeRate(orgCurrency)
    await notifyAffiliateSale({
      orgId,
      affiliateId: attribution.affiliateId,
      saleAmount: (parseFloat(amountUSD) * rate).toFixed(2),
      commissionAmount: (commission * rate).toFixed(2),
      currency: orgCurrency,
    })
  }
}

// ─────────────────── order.created (downgrade credits) ───────────────────
async function handleOrderCreated(orgId: string, order: any) {
  // Positive orders are recorded on order.paid, once the payment succeeded.
  // A downgrade credit is a negative order that is already settled, so record it here.
  const settled = order?.paid === true || order?.status === "paid"
  if (settled && Number(order?.net_amount ?? 0) < 0) {
    await handleOrderCredit(orgId, order)
  }
}

// Same approach as Stripe and Paddle: a negative invoice row. The commission is
// negative for percentage plans and 0 for flat fees.
async function handleOrderCredit(orgId: string, order: any) {
  if (!order?.id) return

  const customerId: string | undefined = order.customer_id ?? order.customer?.id
  const subscriptionId: string | null = order.subscription_id ?? null
  if (!customerId || !subscriptionId) return

  // order.created and order.paid can carry the same credit at the same time
  const lockKey = `polar:credit:${order.id}`
  const acquired = await redis.set(lockKey, "1", { nx: true, ex: 3600 })
  if (!acquired) return

  try {
    if (await findPolarInvoice(order.id)) return

    const attribution = await resolvePolarAttribution(orgId, {
      metadata: order.metadata,
      subscriptionMetadata: order.subscription?.metadata,
      discountId: order.discount_id,
      subscriptionId,
    })
    if (!attribution) return

    // Outside the commission window nothing is deducted (same as Stripe and Paddle)
    const exp = await getSubscriptionExpiration(subscriptionId)
    const orderDate = order.created_at ? new Date(order.created_at) : new Date()
    if (exp && orderDate > exp.expirationDate) return

    const netCents = Number(order.net_amount ?? 0)
    const rawCurrency = String(order.currency ?? "usd").toUpperCase()
    const rawAmount = safeFormatAmount(netCents)
    const { amount: amountUSD } = await convertToUSD(
      netCents,
      rawCurrency,
      getCurrencyDecimals(rawCurrency)
    )

    const commission =
      attribution.commissionType === "PERCENTAGE"
        ? (parseFloat(amountUSD) *
            (parseFloat(attribution.commissionValue) || 0)) /
          100
        : 0

    const [created] = await db
      .insert(affiliateInvoice)
      .values({
        paymentProvider: "polar",
        transactionId: order.id,
        subscriptionId,
        customerId,
        amount: amountUSD.toString(),
        currency: "USD",
        rawAmount,
        rawCurrency,
        commission: commission.toFixed(2),
        paidAmount: "0.00",
        unpaidAmount: commission.toFixed(2),
        promotionCodeId: attribution.promo?.id ?? null,
        affiliateLinkId: attribution.linkId,
        reason: "subscription_update",
      })
      .onConflictDoNothing()
      .returning({ id: affiliateInvoice.id })

    if (!created) return

    if (attribution.promo) {
      await updatePromoStats(attribution.promo.id, amountUSD)
    }
  } catch (err) {
    await redis.del(lockKey) // let Polar's retry try again
    throw err
  }
}

// ───────────────────────── order.refunded ─────────────────────────
async function handleOrderRefunded(orgId: string, order: any) {
  if (!order?.id) return

  const invoice = await findPolarInvoice(order.id)
  if (!invoice) return

  const net = Number(order.net_amount ?? 0)
  const refunded = Number(order.refunded_amount ?? 0) // cumulative, in cents
  if (!(net > 0) || !(refunded > 0)) return

  const ratio = Math.min(1, refunded / net)

  // refunded_amount is cumulative, so always derive from the ORIGINAL commission
  // (recomputed from the stored USD amount) to stay correct across several
  // partial refunds and repeated deliveries.
  const attribution = await resolvePolarAttribution(orgId, {
    metadata: order.metadata,
    subscriptionMetadata: order.subscription?.metadata,
    discountId: order.discount_id,
    subscriptionId: order.subscription_id,
  })
  const originalCommission = attribution
    ? calcCommission(
        parseFloat(invoice.amount || "0"),
        attribution.commissionType,
        attribution.commissionValue
      )
    : parseFloat(invoice.commission || "0")

  const newCommission = Math.max(0, originalCommission * (1 - ratio))
  if (newCommission > parseFloat(invoice.commission || "0")) return
  const unpaid = Math.max(
    0,
    newCommission - parseFloat(invoice.paidAmount || "0")
  )
  const isFullRefund = ratio >= 0.999

  await db
    .update(affiliateInvoice)
    .set({
      refundedAt: isFullRefund ? new Date() : null,
      commission: newCommission.toFixed(2),
      unpaidAmount: unpaid.toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(affiliateInvoice.id, invoice.id))
}

// ───────────────────── subscription.created (trials) ─────────────────────
// A trial has no paid order at signup, so the commission window is anchored
// here: trial end + the configured duration.
async function handleSubscriptionCreated(orgId: string, sub: any) {
  if (!sub?.id || !sub.trial_end) return

  const trialEnd = new Date(sub.trial_end)
  if (!(trialEnd > new Date())) return

  const attribution = await resolvePolarAttribution(orgId, {
    metadata: sub.metadata,
    discountId: sub.discount_id,
  })
  if (!attribution) return

  const expirationDate = calculateExpirationDate(
    trialEnd,
    attribution.durationValue,
    attribution.durationUnit
  )

  await db
    .insert(subscriptionExpiration)
    .values({
      subscriptionId: sub.id,
      expirationDate,
      promotionCodeId: attribution.promo?.id ?? null,
    })
    .onConflictDoUpdate({
      target: subscriptionExpiration.subscriptionId,
      set: {
        expirationDate,
        promotionCodeId: attribution.promo?.id ?? null,
        updatedAt: new Date(),
      },
    })
}
