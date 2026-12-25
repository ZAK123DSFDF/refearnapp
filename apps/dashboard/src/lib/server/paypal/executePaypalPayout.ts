import "server-only"
import { db } from "@/db/drizzle"
import {
  Currency,
  organization,
  organizationPaypalAccount,
  payoutBatch,
  payoutRecord,
  payoutReference,
} from "@/db/schema"
import { eq } from "drizzle-orm"
import { decrypt } from "@/lib/server/encryption"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import {
  createPaypalBatchPayout,
  getPaypalAccessToken,
  PaypalApiError,
} from "@/lib/server/paypal/client"
import { customAlphabet } from "nanoid"
import { getInFlightAffiliateIds } from "@/lib/server/payout/getInFlightAffiliateIds"

const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
const generateRefId = customAlphabet(alphabet, 8)

export interface ExecutePaypalResult {
  status: "sent" | "skipped_empty" | "config_error" | "transient_error"
  batchId?: string
  paypalBatchId?: string
  count: number
  totalAmount: number
  error?: string
}

export async function executePaypalPayout(
  orgId: string
): Promise<ExecutePaypalResult> {
  const [org, account] = await Promise.all([
    db.query.organization.findFirst({ where: eq(organization.id, orgId) }),
    db.query.organizationPaypalAccount.findFirst({
      where: eq(organizationPaypalAccount.orgId, orgId),
    }),
  ])

  if (!org || !account) {
    return {
      status: "config_error",
      count: 0,
      totalAmount: 0,
      error: "PayPal API account is not connected.",
    }
  }

  let clientId: string
  let clientSecret: string
  try {
    clientId = decrypt(account.encryptedClientId)
    clientSecret = decrypt(account.encryptedClientSecret)
  } catch {
    return {
      status: "config_error",
      count: 0,
      totalAmount: 0,
      error: "Stored PayPal credentials could not be decrypted.",
    }
  }

  // Reuse existing eligibility, hold-period, fraud & threshold rules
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
      "paypal"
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
      error: err?.message ?? "Failed to calculate eligible PayPal payouts.",
    }
  }

  if (exportRows.length === 0) {
    return { status: "skipped_empty", count: 0, totalAmount: 0 }
  }

  const currency = org.currency as Currency
  const totalAmount = exportRows.reduce((s, r) => s + Number(r.unpaid || 0), 0)

  // 1. Pre-create payout_batch + payout_reference + payout_record rows
  const created = await db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(payoutBatch)
      .values({
        orgId,
        provider: "paypal",
        totalAmount: totalAmount.toFixed(2),
        currency,
        itemCount: exportRows.length,
      })
      .returning({ id: payoutBatch.id })

    const items = exportRows.map((row) => ({
      refId: generateRefId(),
      affiliateId: row.id as string,
      receiver: String(row.paypalEmail).trim().toLowerCase(),
      amount: Number(Number(row.unpaid).toFixed(2)),
    }))

    await tx.insert(payoutReference).values(
      items.map((item) => ({
        refId: item.refId,
        orgId,
        affiliateId: item.affiliateId,
        provider: "paypal" as const,
        expectedAmount: item.amount.toFixed(2),
        currency,
        isUnpaid: false,
      }))
    )

    await tx.insert(payoutRecord).values(
      items.map((item) => ({
        batchId: batch.id,
        refId: item.refId,
        orgId,
        affiliateId: item.affiliateId,
        provider: "paypal" as const,
        amount: item.amount.toFixed(2),
        currency,
        verificationStatus: "unverified" as const,
      }))
    )

    return { batchId: batch.id, items }
  })

  // 2. Authenticate and submit the single PayPal batch payout
  try {
    const accessToken = await getPaypalAccessToken(
      clientId,
      clientSecret,
      account.environment
    )

    const payoutRes = await createPaypalBatchPayout(
      accessToken,
      account.environment,
      {
        batchId: created.batchId,
        emailSubject: `You have a payout from ${org.name}!`,
        emailMessage: `Thank you for promoting ${org.name}. Here is your affiliate commission payout.`,
        items: created.items.map((item) => ({
          recipient_type: "EMAIL",
          amount: { value: item.amount.toFixed(2), currency },
          receiver: item.receiver,
          note: `Ref: ${item.refId}`,
          sender_item_id: item.refId,
        })),
      }
    )

    const paypalBatchId = payoutRes.batch_header.payout_batch_id
    const now = new Date()

    await db.transaction(async (tx) => {
      await tx
        .update(payoutRecord)
        .set({
          externalOrderId: paypalBatchId,
          updatedAt: now,
        })
        .where(eq(payoutRecord.batchId, created.batchId))

      await tx
        .update(organizationPaypalAccount)
        .set({
          lastPayoutRunAt: now,
          lastPayoutError: null,
          updatedAt: now,
        })
        .where(eq(organizationPaypalAccount.orgId, orgId))
    })

    return {
      status: "sent",
      batchId: created.batchId,
      paypalBatchId,
      count: created.items.length,
      totalAmount,
    }
  } catch (err: any) {
    const isApiErr = err instanceof PaypalApiError
    const errMsg = err?.message ?? "PayPal batch payout failed."
    const now = new Date()

    await db.transaction(async (tx) => {
      await tx
        .update(payoutRecord)
        .set({
          verificationStatus: "failed",
          failureReason: errMsg,
          updatedAt: now,
        })
        .where(eq(payoutRecord.batchId, created.batchId))

      await tx
        .update(organizationPaypalAccount)
        .set({
          lastPayoutRunAt: now,
          lastPayoutError: errMsg,
          updatedAt: now,
        })
        .where(eq(organizationPaypalAccount.orgId, orgId))
    })

    const isConfigError =
      isApiErr && [400, 401, 403, 404, 422].includes(err.status)

    return {
      status: isConfigError ? "config_error" : "transient_error",
      batchId: created.batchId,
      count: 0,
      totalAmount: 0,
      error: errMsg,
    }
  }
}
