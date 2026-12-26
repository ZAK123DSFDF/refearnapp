import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliateInvoice, subscriptionExpiration } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { getPaddleAccount } from "@/lib/server/organization/getPaddleAccount"
import { verifyPaddleWebhook } from "@/lib/server/paddle/verifyPaddleWebhook"
import { decrypt } from "@/lib/server/encryption"
import {
  resolvePaddleAttribution,
  type PaddleAttribution,
} from "@/lib/server/paddle/resolvePaddleAttribution"
import { upsertPaddleDiscount } from "@/lib/server/paddle/syncPaddleDiscounts"
import { calcCommission } from "@/lib/server/polar/resolvePolarAttribution"
import {
  claimWebhookEvent,
  completeWebhookEvent,
  releaseWebhookEvent,
  withWebhookDedupe,
} from "@/lib/server/webhooks/withWebhookDedupe"
import { getSubscriptionExpiration } from "@/services/getSubscriptionExpiration"
import { notifyAffiliateSale } from "@/services/notifyAffiliateSale"
import { calculateExpirationDate } from "@/util/CalculateExpiration"
import { convertToUSD } from "@/util/CurrencyConvert"
import { ExchangeRate } from "@/util/ExchangeRate"
import { getCurrencyDecimals } from "@/util/CurrencyDecimal"
import { safeFormatAmount } from "@/util/SafeParse"
import { updatePromoStats } from "@/util/updatePromoStats"
import { convertPaddleReferral } from "@/util/convertPaddleReferral"
import { applyCumulativeRefund } from "@/util/applyCumulativeRefund"
import { evaluateFraud } from "@/lib/server/fraud/evaluateFraud"

type Params = { orgId: string }
type PaddleEvent = { event_id: string; event_type: string; data: any }

const parseDate = (v: unknown): Date | null => {
  if (!v) return null
  const d = new Date(String(v))
  return Number.isNaN(d.getTime()) ? null : d
}

export const POST = handleRoute<Params>(
  "Paddle Affiliate Webhook",
  async (request, { orgId }) => {
    const rawBody = await request.text()
    const signatureHeader = request.headers.get("paddle-signature")

    if (!signatureHeader) {
      throw new AppError({
        error: "MISSING_SIGNATURE",
        toast: "Missing Paddle Signature Header",
        status: 400,
      })
    }

    const account = await getPaddleAccount(orgId)
    if (!account) {
      throw new AppError({
        error: "ACCOUNT_NOT_FOUND",
        toast: "Paddle account not configured for this org",
        status: 404,
      })
    }

    let secret: string | null = null
    if (account.encryptedWebhookSecret) {
      try {
        secret = decrypt(account.encryptedWebhookSecret)
      } catch {
        throw new AppError({
          error: "SECRET_UNREADABLE",
          toast: "Stored webhook secret could not be decrypted",
          status: 500,
        })
      }
    } else {
      secret = account.webhookPublicKey
    }

    if (!secret || !verifyPaddleWebhook(rawBody, signatureHeader, secret)) {
      throw new AppError({
        error: "INVALID_SIGNATURE",
        toast: "Signature verification failed",
        status: 401,
      })
    }

    // Parse only AFTER verification
    let event: PaddleEvent
    try {
      event = JSON.parse(rawBody)
    } catch {
      throw new AppError({ error: "INVALID_PAYLOAD", status: 400 })
    }
    if (!event?.event_id || !event.event_type) {
      throw new AppError({ error: "INVALID_PAYLOAD", status: 400 })
    }

    // Each Paddle event is processed once per organization
    return withWebhookDedupe("paddle", `${orgId}:${event.event_id}`, async () => {
      switch (event.event_type) {
        case "transaction.completed":
          await handleTransactionCompleted(orgId, event.data)
          break
        case "subscription.created":
        case "subscription.trialing":
          await handleSubscriptionTrial(orgId, event.data)
          break
        case "adjustment.created":
        case "adjustment.updated":
          await handleAdjustment(orgId, event.data)
          break
        case "discount.created":
        case "discount.updated":
        case "discount.imported":
          await upsertPaddleDiscount(orgId, event.data)
          break
        // any other event: acknowledge so Paddle doesn't retry
      }
      return NextResponse.json({ received: true, ok: true }, { status: 200 })
    })
  }
)

const findPaddleInvoice = (transactionId: string) =>
  db.query.affiliateInvoice.findFirst({
    where: (t, { eq, and }) =>
      and(eq(t.paymentProvider, "paddle"), eq(t.transactionId, transactionId)),
  })

// ───────────────────── transaction.completed ─────────────────────
async function handleTransactionCompleted(orgId: string, tx: any) {
  if (!tx?.id || !tx.details?.totals) return
  // Card updates can be zero-value (or tiny) transactions: never a sale
  if (tx.origin === "subscription_payment_method_change") return

  const customerId: string | undefined = tx.customer_id ?? undefined
  if (!customerId) {
    console.warn("Paddle transaction without customer id:", tx.id)
    return
  }

  // Cheap idempotency check (the unique index is the real guard)
  if (await findPaddleInvoice(tx.id)) return

  const attribution = await resolvePaddleAttribution(orgId, {
    customData: tx.custom_data,
    discountId: tx.discount_id,
    subscriptionId: tx.subscription_id,
  })
  if (!attribution) return

  const totals = tx.details.totals
  const subscriptionId: string | null = tx.subscription_id ?? null
  const txDate =
    parseDate(tx.billed_at) ?? parseDate(tx.created_at) ?? new Date()
  const rawCurrency = String(
    totals.currency_code ?? tx.currency_code ?? "USD"
  ).toUpperCase()

  // Paddle amounts are minor units. Net = after discount, before tax.
  const netMinor = Number(totals.total ?? 0) - Number(totals.tax ?? 0)

  // Free checkout (trial start / 100% discount)
  if (netMinor === 0) {
    return recordTrialStart(orgId, tx, customerId, subscriptionId, attribution)
  }

  // A negative net is a credit (downgrade): only meaningful for a subscription
  const isCredit = netMinor < 0
  if (isCredit && !subscriptionId) return

  // Commission window (e.g. "first 3 months")
  let existingExp = null
  if (subscriptionId) {
    existingExp = await getSubscriptionExpiration(subscriptionId)
    if (existingExp && txDate > existingExp.expirationDate) {
      console.log(
        `Skipping commission for expired subscription: ${subscriptionId}`
      )
      return
    }
  }

  const rawAmount = safeFormatAmount(netMinor)
  const { amount: amountUSD } = await convertToUSD(
    netMinor,
    rawCurrency,
    getCurrencyDecimals(rawCurrency)
  )
  const amountNum = parseFloat(amountUSD)

  // Credits: negative row, commission negative for percentage plans, 0 for flat fees
  const commission = isCredit
    ? attribution.commissionType === "PERCENTAGE"
      ? (amountNum * (parseFloat(attribution.commissionValue) || 0)) / 100
      : 0
    : calcCommission(
        amountNum,
        attribution.commissionType,
        attribution.commissionValue
      )

  // The window is created once, from the transaction date. It is an absolute
  // date, so a retry after a half-finished delivery can't extend it twice.
  if (subscriptionId && !isCredit && !existingExp) {
    await db
      .insert(subscriptionExpiration)
      .values({
        subscriptionId,
        expirationDate: calculateExpirationDate(
          txDate,
          attribution.durationValue,
          attribution.durationUnit
        ),
        promotionCodeId: attribution.promo?.id ?? null,
      })
      .onConflictDoNothing()
  }

  const prior = subscriptionId
    ? await db
        .select({ reason: affiliateInvoice.reason })
        .from(affiliateInvoice)
        .where(
          and(
            eq(affiliateInvoice.paymentProvider, "paddle"),
            eq(affiliateInvoice.subscriptionId, subscriptionId)
          )
        )
    : []
  // A trial_start invoice is the first invoice (it converts the referral),
  // but the first PAID invoice after it is still the subscription_create
  const isFirstInvoice = prior.length === 0
  const hadPaidInvoice = prior.some((r) => r.reason !== "trial_start")

  const reason: "one_time" | "subscription_create" | "subscription_update" =
    !subscriptionId
      ? "one_time"
      : isCredit || hadPaidInvoice
        ? "subscription_update"
        : "subscription_create"

  const isRenewal = reason === "subscription_update"
  const buyerEmail =
    attribution.email ??
    tx.customer?.email ??
    tx.billing_details?.email ??
    null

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
      paymentProvider: "paddle",
      transactionId: tx.id,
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

  // Another delivery of this transaction won the race. It does the rest.
  if (!created) return

  // Only the first invoice converts the referral; renewals must not add rows
  if (isFirstInvoice && !isCredit) {
    await convertPaddleReferral({
      email: attribution.email,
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

  if (!isCredit && commission > 0) {
    const orgCurrency = attribution.organization.currency ?? "USD"
    const rate = await ExchangeRate(orgCurrency)
    await notifyAffiliateSale({
      orgId,
      affiliateId: attribution.affiliateId,
      saleAmount: (amountNum * rate).toFixed(2),
      commissionAmount: (commission * rate).toFixed(2),
      currency: orgCurrency,
    })
  }
}

// A free subscription checkout (trial). Recorded so the referral converts now and
// the first paid renewal can find its attribution even without custom_data.
async function recordTrialStart(
  orgId: string,
  tx: any,
  customerId: string,
  subscriptionId: string | null,
  attribution: PaddleAttribution
) {
  if (!subscriptionId || tx.origin !== "web") return

  const [created] = await db
    .insert(affiliateInvoice)
    .values({
      paymentProvider: "paddle",
      transactionId: tx.id,
      subscriptionId,
      customerId,
      amount: "0.00",
      currency: "USD",
      rawAmount: "0.00",
      rawCurrency: String(
        tx.details?.totals?.currency_code ?? tx.currency_code ?? "USD"
      ).toUpperCase(),
      commission: "0.00",
      paidAmount: "0.00",
      unpaidAmount: "0.00",
      promotionCodeId: attribution.promo?.id ?? null,
      affiliateLinkId: attribution.linkId,
      reason: "trial_start",
    })
    .onConflictDoNothing()
    .returning({ id: affiliateInvoice.id })
  if (!created) return

  await convertPaddleReferral({
    email: attribution.email,
    customerId,
    affiliateId: attribution.affiliateId,
    organizationId: orgId,
    affiliateLinkId: attribution.linkId,
    promotionCodeId: attribution.promo?.id ?? null,
    amount: "0",
    commission: 0,
  })
}

// ───────────────── subscription.created / .trialing ─────────────────
// A trial has no paid transaction at signup, so the commission window is anchored
// here: trial end + the configured duration. Absolute date => safe to redeliver.
async function handleSubscriptionTrial(orgId: string, sub: any) {
  if (!sub?.id || sub.status !== "trialing") return

  const trialEnds = (sub.items ?? [])
    .map((i: any) => parseDate(i?.trial_dates?.ends_at))
    .filter((d: Date | null): d is Date => d !== null)
  const trialEnd =
    trialEnds.length > 0
      ? new Date(Math.max(...trialEnds.map((d: Date) => d.getTime())))
      : parseDate(sub.next_billed_at)
  if (!trialEnd) return

  const attribution = await resolvePaddleAttribution(orgId, {
    customData: sub.custom_data,
    discountId: sub.discount?.id,
    subscriptionId: sub.id,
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

// ─────────────── adjustment.created / adjustment.updated ───────────────
// Auto-approved refunds only ever arrive as adjustment.created; manually approved
// ones arrive as adjustment.updated. Both can describe the same adjustment, so
// each adjustment id is applied exactly once.
async function handleAdjustment(orgId: string, adj: any) {
  if (!adj?.id || adj.status !== "approved") return
  if (adj.action !== "refund" && adj.action !== "chargeback") return

  const key = `${orgId}:adjustment:${adj.id}`
  const claim = await claimWebhookEvent("paddle", key)
  if (claim === "duplicate") return
  if (claim === "in_progress") {
    // Same adjustment is running in another delivery: 409 so Paddle retries later
    throw new AppError({ error: "ADJUSTMENT_IN_PROGRESS", status: 409 })
  }

  try {
    await applyAdjustment(adj)
    await completeWebhookEvent("paddle", key)
  } catch (err) {
    await releaseWebhookEvent("paddle", key).catch(() => {})
    throw err
  }
}

async function applyAdjustment(adj: any) {
  const invoice = await findPaddleInvoice(adj.transaction_id)
  if (!invoice) return

  const originalNetUSD = parseFloat(invoice.amount || "0")
  if (!(originalNetUSD > 0)) return

  // Each Paddle adjustment is INCREMENTAL. The ratio already refunded is derived
  // from how far the commission has dropped below its pinned original.
  const original = parseFloat(
    invoice.originalCommission ?? invoice.commission ?? "0"
  )
  const current = parseFloat(invoice.commission ?? "0")
  const refundedSoFar = original > 0 ? 1 - current / original : 0

  let ratio: number
  if (adj.type === "full") {
    ratio = 1
  } else {
    // totals.subtotal is the refunded amount before tax (our invoice amount is net)
    const refundMinor = Number(adj.totals?.subtotal ?? 0)
    if (!(refundMinor > 0)) return
    const cur = String(
      adj.totals?.currency_code ?? adj.currency_code ?? "USD"
    ).toUpperCase()
    const { amount } = await convertToUSD(
      refundMinor,
      cur,
      getCurrencyDecimals(cur)
    )
    ratio = refundedSoFar + parseFloat(amount) / originalNetUSD
  }

  await applyCumulativeRefund(invoice, ratio)
}
