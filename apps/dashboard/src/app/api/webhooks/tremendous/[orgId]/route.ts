import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationTremendousAccount, payoutRecord } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { decrypt } from "@/lib/server/encryption"
import { verifyTremendousWebhook } from "@/lib/server/tremendous/verifyTremendousWebhook"
import { withWebhookDedupe } from "@/lib/server/webhooks/withWebhookDedupe"
import { markRefInvoicesPaidWithSnapshot } from "@/lib/server/internal/processTransactions"

type Params = { orgId: string }

type TremendousWebhookEvent = {
  uuid?: string
  event: string
  created_utc?: string
  payload?: {
    resource?: { id?: string; type?: string }
    meta?: { reason?: string; status?: string; [key: string]: unknown }
  }
}

export const POST = handleRoute<Params>(
  "Tremendous Payout Webhook",
  async (req, { orgId }) => {
    const rawBody = await req.text()
    const signature = req.headers.get("tremendous-webhook-signature")

    if (!signature) {
      throw new AppError({
        error: "MISSING_SIGNATURE",
        toast: "Missing Tremendous webhook signature",
        status: 400,
      })
    }

    const account = await db.query.organizationTremendousAccount.findFirst({
      where: eq(organizationTremendousAccount.orgId, orgId),
    })
    if (!account || !account.encryptedWebhookSecret) {
      throw new AppError({
        error: "ACCOUNT_NOT_FOUND",
        toast: "Tremendous webhook not configured for this org",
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

    if (!verifyTremendousWebhook(rawBody, signature, secret)) {
      throw new AppError({
        error: "INVALID_SIGNATURE",
        toast: "Invalid Tremendous webhook signature",
        status: 401,
      })
    }

    let event: TremendousWebhookEvent
    try {
      event = JSON.parse(rawBody)
    } catch {
      throw new AppError({ error: "INVALID_PAYLOAD", status: 400 })
    }

    if (!event?.event) {
      throw new AppError({ error: "INVALID_PAYLOAD", status: 400 })
    }

    const eventKey = `${orgId}:${event.uuid ?? `${event.event}:${event.payload?.resource?.id ?? "na"}`}`

    return withWebhookDedupe("tremendous", eventKey, async () => {
      const rewardId =
        event.payload?.resource?.type === "rewards"
          ? event.payload.resource.id
          : null

      if (rewardId) {
        if (event.event === "REWARDS.DELIVERY.SUCCEEDED") {
          await handleRewardSucceeded(orgId, rewardId)
        } else if (event.event === "REWARDS.DELIVERY.FAILED") {
          await handleRewardFailed(
            orgId,
            rewardId,
            String(event.payload?.meta?.reason ?? "Delivery failed")
          )
        }
      }

      // Always 200 ACK simulated/unrelated events so Tremendous doesn't retry 17x
      return NextResponse.json({ ok: true, received: true }, { status: 200 })
    })
  }
)

async function handleRewardSucceeded(orgId: string, rewardId: string) {
  await db.transaction(async (tx) => {
    const rec = await tx.query.payoutRecord.findFirst({
      where: and(
        eq(payoutRecord.orgId, orgId),
        eq(payoutRecord.externalRewardId, rewardId)
      ),
    })
    if (!rec) return // Unknown / simulated reward ID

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
        paidInvoiceSnapshot: snapshot,
        updatedAt: now,
      })
      .where(eq(payoutRecord.id, rec.id))
  })
}

async function handleRewardFailed(
  orgId: string,
  rewardId: string,
  reason: string
) {
  await db
    .update(payoutRecord)
    .set({
      verificationStatus: "failed",
      failureReason: reason,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(payoutRecord.orgId, orgId),
        eq(payoutRecord.externalRewardId, rewardId),
        eq(payoutRecord.verificationStatus, "unverified")
      )
    )
}
