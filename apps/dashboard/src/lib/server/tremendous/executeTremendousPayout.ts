import "server-only"
import { db } from "@/db/drizzle"
import {
  Currency,
  organization,
  organizationTremendousAccount,
  payoutBatch,
  payoutRecord,
  payoutReference,
} from "@/db/schema"
import { eq } from "drizzle-orm"
import { decrypt } from "@/lib/server/encryption"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import {
  createTremendousOrder,
  TremendousApiError,
} from "@/lib/server/tremendous/client"
import { markRefInvoicesPaidWithSnapshot } from "@/lib/server/internal/processTransactions"
import { customAlphabet } from "nanoid"
import { getInFlightAffiliateIds } from "@/lib/server/payout/getInFlightAffiliateIds"

const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
const generateRefId = customAlphabet(alphabet, 8)

export function getNextFirstOfMonthUtc(from = new Date()): Date {
  return new Date(
    Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1, 0, 0, 0, 0)
  )
}

export interface ExecuteTremendousResult {
  status: "sent" | "skipped_empty" | "config_error" | "transient_error"
  batchId?: string
  orderId?: string
  count: number
  failedCount?: number
  totalAmount: number
  error?: string
}

export async function executeTremendousPayout(
  orgId: string
): Promise<ExecuteTremendousResult> {
  const [org, account] = await Promise.all([
    db.query.organization.findFirst({ where: eq(organization.id, orgId) }),
    db.query.organizationTremendousAccount.findFirst({
      where: eq(organizationTremendousAccount.orgId, orgId),
    }),
  ])

  if (!org || !account) {
    return {
      status: "config_error",
      count: 0,
      totalAmount: 0,
      error: "Tremendous account is not connected.",
    }
  }
  if (!account.campaignId) {
    return {
      status: "config_error",
      count: 0,
      totalAmount: 0,
      error: "No Tremendous campaign selected.",
    }
  }

  let apiKey: string
  try {
    apiKey = decrypt(account.encryptedApiKey)
  } catch {
    return {
      status: "config_error",
      count: 0,
      totalAmount: 0,
      error: "Stored Tremendous API key could not be decrypted.",
    }
  }

  // Reuse existing eligibility, hold-period, fraud, threshold & split_50_50 math
  let exportRows: any[] = []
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
      "tremendous"
    )
    if (res.ok && res.data.mode === "EXPORT") {
      exportRows = res.data.rows
      const inFlightIds = await getInFlightAffiliateIds(orgId)
      exportRows = exportRows.filter((row) => !inFlightIds.has(row.id))

      if (exportRows.length === 0) {
        return { status: "skipped_empty", count: 0, totalAmount: 0 }
      }
    }
  } catch (err: any) {
    if (err?.status === 400) {
      return { status: "skipped_empty", count: 0, totalAmount: 0 }
    }
    return {
      status: "transient_error",
      count: 0,
      totalAmount: 0,
      error: err?.message ?? "Failed to calculate eligible payouts.",
    }
  }

  if (exportRows.length === 0) {
    return { status: "skipped_empty", count: 0, totalAmount: 0 }
  }

  const currency = org.currency as Currency
  const totalPlannedAmount = exportRows.reduce(
    (s, r) => s + Number(r.unpaid || 0),
    0
  )

  // 1. Create 1 payout_batch + per-affiliate payout_reference & payout_record rows
  const created = await db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(payoutBatch)
      .values({
        orgId,
        provider: "tremendous",
        totalAmount: totalPlannedAmount.toFixed(2),
        currency,
        itemCount: exportRows.length,
      })
      .returning({ id: payoutBatch.id })

    const items = exportRows.map((row) => ({
      refId: generateRefId(),
      affiliateId: row.id as string,
      recipientName: String(row.name || row.email || "Affiliate"),
      recipientEmail: String(row.tremendousEmail).trim().toLowerCase(),
      amount: Number(Number(row.unpaid).toFixed(2)),
    }))

    await tx.insert(payoutReference).values(
      items.map((item) => ({
        refId: item.refId,
        orgId,
        affiliateId: item.affiliateId,
        provider: "tremendous" as const,
        expectedAmount: item.amount.toFixed(2),
        currency,
        isUnpaid: false,
      }))
    )

    const records = await tx
      .insert(payoutRecord)
      .values(
        items.map((item) => ({
          batchId: batch.id,
          refId: item.refId,
          orgId,
          affiliateId: item.affiliateId,
          provider: "tremendous" as const,
          amount: item.amount.toFixed(2),
          currency,
          verificationStatus: "unverified" as const,
        }))
      )
      .returning({ id: payoutRecord.id, refId: payoutRecord.refId })

    return { batchId: batch.id, items, records }
  })

  // 2. Submit 1 Tremendous order per affiliate (Tremendous requires 1 reward per order)
  const now = new Date()
  let sentCount = 0
  let sentAmount = 0
  let failedCount = 0
  let firstOrderId: string | undefined
  let lastError: string | null = null
  let sawConfigError = false
  let sawTransientError = false
  let abortReason: string | null = null

  for (let i = 0; i < created.records.length; i++) {
    const rec = created.records[i]
    const item = created.items[i]

    // Short-circuit remaining calls after a fatal 401/402 error
    if (abortReason) {
      await db
        .update(payoutRecord)
        .set({
          verificationStatus: "failed",
          failureReason: abortReason,
          updatedAt: new Date(),
        })
        .where(eq(payoutRecord.id, rec.id))
      failedCount++
      continue
    }

    try {
      const orderRes = await createTremendousOrder(apiKey, {
        external_id: rec.id,
        payment: { funding_source_id: account.fundingSourceId || "balance" },
        rewards: [
          {
            value: { denomination: item.amount, currency_code: currency },
            campaign_id: account.campaignId!,
            delivery: { method: "EMAIL" },
            recipient: {
              name: item.recipientName,
              email: item.recipientEmail,
            },
          },
        ],
      })

      const order = orderRes.order
      const reward = order.rewards?.[0]
      if (!firstOrderId) firstOrderId = order.id

      const deliveredNow =
        reward?.delivery?.status?.toUpperCase() === "SUCCEEDED"

      await db.transaction(async (tx) => {
        const snapshot =
          deliveredNow && rec.refId
            ? await markRefInvoicesPaidWithSnapshot(tx, rec.refId)
            : null

        await tx
          .update(payoutRecord)
          .set({
            externalOrderId: order.id,
            externalRewardId: reward?.id ?? null,
            ...(deliveredNow
              ? {
                  verificationStatus: "verified" as const,
                  paidAt: now,
                  verifiedAt: now,
                  paidInvoiceSnapshot: snapshot,
                }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(payoutRecord.id, rec.id))
      })

      sentCount++
      sentAmount += item.amount
    } catch (err: any) {
      const isApiErr = err instanceof TremendousApiError
      const msg = err?.message ?? "Tremendous order failed."
      lastError = msg

      if (isApiErr && [401, 402, 403].includes(err.status)) {
        sawConfigError = true
        abortReason = msg
      } else if (isApiErr && [400, 404, 422].includes(err.status)) {
        sawConfigError = true
      } else {
        sawTransientError = true
      }

      await db
        .update(payoutRecord)
        .set({
          verificationStatus: "failed",
          failureReason: msg,
          updatedAt: new Date(),
        })
        .where(eq(payoutRecord.id, rec.id))

      failedCount++
    }
  }

  await db
    .update(organizationTremendousAccount)
    .set({
      lastPayoutRunAt: new Date(),
      lastPayoutError: lastError,
      updatedAt: new Date(),
    })
    .where(eq(organizationTremendousAccount.orgId, orgId))

  if (sentCount > 0) {
    return {
      status: "sent",
      batchId: created.batchId,
      orderId: firstOrderId,
      count: sentCount,
      failedCount,
      totalAmount: sentAmount,
      ...(lastError ? { error: lastError } : {}),
    }
  }

  return {
    status:
      sawConfigError && !sawTransientError ? "config_error" : "transient_error",
    batchId: created.batchId,
    count: 0,
    failedCount,
    totalAmount: 0,
    error: lastError ?? "All Tremendous payout orders failed.",
  }
}
