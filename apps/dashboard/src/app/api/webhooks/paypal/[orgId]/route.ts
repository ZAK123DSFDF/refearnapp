import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationPaypalAccount, payoutRecord } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { decrypt } from "@/lib/server/encryption"
import {
  getPaypalAccessToken,
  verifyPaypalWebhookSignature,
} from "@/lib/server/paypal/client"
import { withWebhookDedupe } from "@/lib/server/webhooks/withWebhookDedupe"
import { markRefInvoicesPaidWithSnapshot } from "@/lib/server/internal/processTransactions"

type Params = { orgId: string }

const FAILED_EVENTS = new Set([
  "PAYMENT.PAYOUTS-ITEM.FAILED",
  "PAYMENT.PAYOUTS-ITEM.DENIED",
  "PAYMENT.PAYOUTS-ITEM.BLOCKED",
  "PAYMENT.PAYOUTS-ITEM.RETURNED",
  "PAYMENT.PAYOUTS-ITEM.REFUNDED",
  "PAYMENT.PAYOUTS-ITEM.CANCELED",
])

type PaypalWebhookEvent = {
  id?: string
  event_type?: string
  summary?: string
  resource?: {
    payout_batch_id?: string
    payout_item_id?: string
    transaction_id?: string
    transaction_status?: string
    payout_item?: {
      sender_item_id?: string
    }
    errors?: {
      name?: string
      message?: string
    }
  }
}

export const POST = handleRoute<Params>(
  "PayPal Payout Webhook",
  async (req, { orgId }) => {
    const rawBody = await req.text()

    const authAlgo = req.headers.get("paypal-auth-algo")
    const certUrl = req.headers.get("paypal-cert-url")
    const transmissionId = req.headers.get("paypal-transmission-id")
    const transmissionSig = req.headers.get("paypal-transmission-sig")
    const transmissionTime = req.headers.get("paypal-transmission-time")

    if (
      !authAlgo ||
      !certUrl ||
      !transmissionId ||
      !transmissionSig ||
      !transmissionTime
    ) {
      throw new AppError({
        error: "MISSING_SIGNATURE",
        toast: "Missing PayPal webhook verification headers",
        status: 400,
      })
    }

    const account = await db.query.organizationPaypalAccount.findFirst({
      where: eq(organizationPaypalAccount.orgId, orgId),
    })
    if (!account || !account.webhookId) {
      throw new AppError({
        error: "ACCOUNT_NOT_FOUND",
        toast: "PayPal webhook not configured for this org",
        status: 404,
      })
    }

    let clientId: string
    let clientSecret: string
    try {
      clientId = decrypt(account.encryptedClientId)
      clientSecret = decrypt(account.encryptedClientSecret)
    } catch {
      throw new AppError({
        error: "SECRET_UNREADABLE",
        toast: "Stored PayPal credentials could not be decrypted",
        status: 500,
      })
    }

    let event: PaypalWebhookEvent
    try {
      event = JSON.parse(rawBody)
    } catch {
      throw new AppError({ error: "INVALID_PAYLOAD", status: 400 })
    }
    if (!event?.id || !event.event_type) {
      throw new AppError({ error: "INVALID_PAYLOAD", status: 400 })
    }

    const accessToken = await getPaypalAccessToken(
      clientId,
      clientSecret,
      account.environment
    )
    const isValid = await verifyPaypalWebhookSignature(
      accessToken,
      account.environment,
      {
        authAlgo,
        certUrl,
        transmissionId,
        transmissionSig,
        transmissionTime,
        webhookId: account.webhookId,
        webhookEvent: event,
      }
    )
    if (!isValid) {
      throw new AppError({
        error: "INVALID_SIGNATURE",
        toast: "Invalid PayPal webhook signature",
        status: 401,
      })
    }

    return withWebhookDedupe("paypal", `${orgId}:${event.id}`, async () => {
      const resource = event.resource
      const refId = resource?.payout_item?.sender_item_id?.trim() || null
      const externalRewardId =
        resource?.transaction_id?.trim() ||
        resource?.payout_item_id?.trim() ||
        null
      const externalOrderId = resource?.payout_batch_id?.trim() || null

      if (refId) {
        if (event.event_type === "PAYMENT.PAYOUTS-ITEM.SUCCEEDED") {
          await handleItemSucceeded(
            orgId,
            refId,
            externalRewardId,
            externalOrderId
          )
        } else if (FAILED_EVENTS.has(event.event_type!)) {
          const reason =
            resource?.errors?.message ??
            resource?.transaction_status ??
            event.summary ??
            "PayPal payout failed"
          await handleItemFailed(
            orgId,
            refId,
            externalRewardId,
            externalOrderId,
            reason
          )
        } else if (event.event_type === "PAYMENT.PAYOUTS-ITEM.UNCLAIMED") {
          await handleItemUnclaimed(
            orgId,
            refId,
            externalRewardId,
            externalOrderId
          )
        }
      }

      return NextResponse.json({ ok: true, received: true }, { status: 200 })
    })
  }
)

async function findRecord(orgId: string, refId: string) {
  return db.query.payoutRecord.findFirst({
    where: and(
      eq(payoutRecord.orgId, orgId),
      eq(payoutRecord.provider, "paypal"),
      eq(payoutRecord.refId, refId)
    ),
  })
}

async function handleItemSucceeded(
  orgId: string,
  refId: string,
  externalRewardId: string | null,
  externalOrderId: string | null
) {
  await db.transaction(async (tx) => {
    const rec = await tx.query.payoutRecord.findFirst({
      where: and(
        eq(payoutRecord.orgId, orgId),
        eq(payoutRecord.provider, "paypal"),
        eq(payoutRecord.refId, refId)
      ),
    })
    if (!rec) return

    const now = new Date()
    const snapshot =
      !rec.paidAt && rec.refId
        ? await markRefInvoicesPaidWithSnapshot(tx, rec.refId)
        : rec.paidInvoiceSnapshot

    await tx
      .update(payoutRecord)
      .set({
        verificationStatus: "verified",
        paidAt: rec.paidAt ?? now,
        verifiedAt: now,
        failureReason: null,
        ...(externalRewardId ? { externalRewardId } : {}),
        ...(externalOrderId ? { externalOrderId } : {}),
        paidInvoiceSnapshot: snapshot,
        updatedAt: now,
      })
      .where(eq(payoutRecord.id, rec.id))
  })
}

async function handleItemFailed(
  orgId: string,
  refId: string,
  externalRewardId: string | null,
  externalOrderId: string | null,
  reason: string
) {
  const rec = await findRecord(orgId, refId)
  if (!rec || rec.verificationStatus === "verified") return

  await db
    .update(payoutRecord)
    .set({
      verificationStatus: "failed",
      failureReason: reason,
      ...(externalRewardId ? { externalRewardId } : {}),
      ...(externalOrderId ? { externalOrderId } : {}),
      updatedAt: new Date(),
    })
    .where(eq(payoutRecord.id, rec.id))
}

async function handleItemUnclaimed(
  orgId: string,
  refId: string,
  externalRewardId: string | null,
  externalOrderId: string | null
) {
  const rec = await findRecord(orgId, refId)
  if (!rec || rec.paidAt) return

  await db
    .update(payoutRecord)
    .set({
      verificationStatus: "unverified",
      failureReason: "Unclaimed",
      ...(externalRewardId ? { externalRewardId } : {}),
      ...(externalOrderId ? { externalOrderId } : {}),
      updatedAt: new Date(),
    })
    .where(eq(payoutRecord.id, rec.id))
}
