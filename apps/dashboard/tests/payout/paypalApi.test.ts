import { NextRequest } from "next/server"
import { describe, it, expect, vi, afterEach } from "vitest"
import { addDays } from "date-fns"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  affiliatePayoutMethod,
  organizationPaypalAccount,
  payoutBatch,
  payoutRecord,
  payoutReference,
} from "@/db/schema"
import { encrypt } from "@/lib/server/encryption"
import { executePaypalPayout } from "@/lib/server/paypal/executePaypalPayout"
import { getNextFirstOfMonthUtc } from "@/lib/server/tremendous/executeTremendousPayout"
import { POST as paypalWebhookPOST } from "@/app/api/webhooks/paypal/[orgId]/route"
import { POST as autoPayoutsPOST } from "@/app/api/internal/auto-payouts/route"
import {
  createAffiliate,
  createLink,
  createTestOrg,
  newId,
} from "../helpers/factories"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const setupPaypalOrg = async (
  overrides: Partial<typeof organizationPaypalAccount.$inferInsert> = {}
) => {
  const { org, owner } = await createTestOrg({
    currency: "USD",
    minimumPayoutThreshold: "20.00",
    enabledPayoutProviders: ["tremendous", "paypal"],
  })
  await db.insert(organizationPaypalAccount).values({
    orgId: org.id,
    encryptedClientId: encrypt("paypal_cid_test"),
    encryptedClientSecret: encrypt("paypal_secret_test"),
    webhookId: newId("WH"),
    environment: "sandbox",
    ...overrides,
  })
  return { org, owner }
}

const addEligibleAff = async (
  orgId: string,
  email: string,
  amount = "50.00"
) => {
  const aff = await createAffiliate(orgId)
  await db.insert(affiliatePayoutMethod).values({
    affiliateId: aff.id,
    provider: "paypal",
    accountIdentifier: email,
    isDefault: true,
  })
  const link = await createLink(orgId, aff.id)
  const [inv] = await db
    .insert(affiliateInvoice)
    .values({
      paymentProvider: "stripe",
      customerId: newId("cus"),
      amount: (Number(amount) * 2).toFixed(2),
      currency: "USD",
      commission: amount,
      paidAmount: "0.00",
      unpaidAmount: amount,
      affiliateLinkId: link.id,
      reason: "one_time",
      status: "pending",
      holdUntil: addDays(new Date(), -10),
    })
    .returning()
  return { aff, link, inv }
}

const validPaypalHeaders = () => ({
  "Content-Type": "application/json",
  "paypal-auth-algo": "SHA256withRSA",
  "paypal-cert-url": "https://api.sandbox.paypal.com/cert.pem",
  "paypal-transmission-id": newId("tx"),
  "paypal-transmission-sig": "sig_test",
  "paypal-transmission-time": new Date().toISOString(),
})

const sendWebhook = (
  orgId: string,
  payload: unknown,
  headers: Record<string, string> = validPaypalHeaders()
) =>
  paypalWebhookPOST(
    new NextRequest(`http://localhost:3000/api/webhooks/paypal/${orgId}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }),
    { params: Promise.resolve({ orgId }) }
  )

const mockPaypalFetch = (
  opts: {
    verifyStatus?: "SUCCESS" | "FAILURE"
    payoutBatchId?: string
    payoutHttpStatus?: number
  } = {}
) => {
  const batchId = opts.payoutBatchId ?? newId("PPBATCH")
  const verifyStatus = opts.verifyStatus ?? "SUCCESS"
  const payoutStatus = opts.payoutHttpStatus ?? 201

  return vi.fn().mockImplementation(async (url: string) => {
    if (url.endsWith("/v1/oauth2/token")) {
      return jsonRes({ access_token: "mock_tok", expires_in: 3600 })
    }
    if (url.endsWith("/v1/notifications/verify-webhook-signature")) {
      return jsonRes({ verification_status: verifyStatus })
    }
    if (url.endsWith("/v1/payments/payouts")) {
      if (payoutStatus >= 400) {
        return jsonRes(
          { name: "AUTHORIZATION_ERROR", message: "Payouts not enabled" },
          payoutStatus
        )
      }
      return jsonRes(
        { batch_header: { payout_batch_id: batchId, batch_status: "PENDING" } },
        payoutStatus
      )
    }
    return jsonRes({ message: "Unexpected URL" }, 500)
  })
}

describe("executePaypalPayout", () => {
  it("sends 1 idempotent batch payout with sender_item_id = refId and leaves invoices unpaid until webhook", async () => {
    const { org } = await setupPaypalOrg()
    const a1 = await addEligibleAff(org.id, "p1@paypal.test", "50.00")
    const a2 = await addEligibleAff(org.id, "p2@paypal.test", "75.00")

    const ppBatchId = newId("PPBATCH")
    const fetchMock = mockPaypalFetch({ payoutBatchId: ppBatchId })
    vi.stubGlobal("fetch", fetchMock)

    const result = await executePaypalPayout(org.id)
    expect(result).toMatchObject({
      status: "sent",
      paypalBatchId: ppBatchId,
      count: 2,
      totalAmount: 125,
    })

    const payoutCall = fetchMock.mock.calls.find(([u]) =>
      String(u).endsWith("/v1/payments/payouts")
    )
    expect(payoutCall).toBeTruthy()
    expect(payoutCall![1].headers["PayPal-Request-Id"]).toBe(result.batchId)
    const body = JSON.parse(String(payoutCall![1].body))
    expect(body.sender_batch_header.sender_batch_id).toBe(result.batchId)
    expect(body.items).toHaveLength(2)

    const recs = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.batchId, result.batchId!))
    expect(recs).toHaveLength(2)
    expect(new Set(body.items.map((i: any) => i.sender_item_id))).toEqual(
      new Set(recs.map((r) => r.refId))
    )
    for (const r of recs) {
      expect(r.externalOrderId).toBe(ppBatchId)
      expect(r.verificationStatus).toBe("unverified")
      expect(r.paidAt).toBeNull()
    }

    const [inv1] = await db
      .select()
      .from(affiliateInvoice)
      .where(eq(affiliateInvoice.id, a1.inv.id))
    const [inv2] = await db
      .select()
      .from(affiliateInvoice)
      .where(eq(affiliateInvoice.id, a2.inv.id))
    expect(inv1.status).toBe("pending")
    expect(inv2.status).toBe("pending")
  })

  it("marks batch failed and saves lastPayoutError on 403", async () => {
    const { org } = await setupPaypalOrg()
    await addEligibleAff(org.id, "p3@paypal.test", "50.00")
    vi.stubGlobal("fetch", mockPaypalFetch({ payoutHttpStatus: 403 }))

    const result = await executePaypalPayout(org.id)
    expect(result.status).toBe("config_error")

    const [acct] = await db
      .select()
      .from(organizationPaypalAccount)
      .where(eq(organizationPaypalAccount.orgId, org.id))
    expect(acct.lastPayoutError).toBeTruthy()

    const recs = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.batchId, result.batchId!))
    expect(recs[0].verificationStatus).toBe("failed")
  })

  it("returns skipped_empty without calling fetch when no affiliates qualify", async () => {
    const { org } = await setupPaypalOrg()
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    expect(await executePaypalPayout(org.id)).toEqual({
      status: "skipped_empty",
      count: 0,
      totalAmount: 0,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("POST /api/webhooks/paypal/[orgId]", () => {
  const seedPendingRecord = async (orgId: string, amount = "60.00") => {
    const { aff, inv } = await addEligibleAff(orgId, "hook@paypal.test", amount)
    const refId = newId("PR").slice(0, 8)
    const [batch] = await db
      .insert(payoutBatch)
      .values({
        orgId,
        provider: "paypal",
        totalAmount: amount,
        currency: "USD",
        itemCount: 1,
      })
      .returning()
    await db.insert(payoutReference).values({
      refId,
      orgId,
      affiliateId: aff.id,
      provider: "paypal",
      expectedAmount: amount,
      currency: "USD",
    })
    const [rec] = await db
      .insert(payoutRecord)
      .values({
        batchId: batch.id,
        refId,
        orgId,
        affiliateId: aff.id,
        provider: "paypal",
        amount,
        currency: "USD",
        verificationStatus: "unverified",
        externalOrderId: newId("PPBATCH"),
      })
      .returning()
    return { rec, inv, refId }
  }

  it("rejects missing headers (400) and invalid signature (401)", async () => {
    const { org } = await setupPaypalOrg()
    const event = {
      id: newId("WH"),
      event_type: "PAYMENT.PAYOUTS-ITEM.SUCCEEDED",
    }

    expect(
      (await sendWebhook(org.id, event, { "Content-Type": "application/json" }))
        .status
    ).toBe(400)

    vi.stubGlobal("fetch", mockPaypalFetch({ verifyStatus: "FAILURE" }))
    expect((await sendWebhook(org.id, event)).status).toBe(401)
  })

  it("handles UNCLAIMED → SUCCEEDED transition, verifies record, marks invoice paid, and dedupes", async () => {
    const { org } = await setupPaypalOrg()
    const { rec, inv, refId } = await seedPendingRecord(org.id, "60.00")
    vi.stubGlobal("fetch", mockPaypalFetch({ verifyStatus: "SUCCESS" }))

    const itemId = newId("ITEM")
    const txId = newId("TX")
    const batchId = newId("PPBATCH")

    // 1. UNCLAIMED keeps invoice unpaid
    const unclaimedRes = await sendWebhook(org.id, {
      id: newId("WH_EVT"),
      event_type: "PAYMENT.PAYOUTS-ITEM.UNCLAIMED",
      resource: {
        payout_batch_id: batchId,
        payout_item_id: itemId,
        payout_item: { sender_item_id: refId },
      },
    })
    expect(unclaimedRes.status).toBe(200)
    const [afterUnclaimed] = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.id, rec.id))
    expect(afterUnclaimed).toMatchObject({
      verificationStatus: "unverified",
      failureReason: "Unclaimed",
      paidAt: null,
      externalRewardId: itemId,
    })

    // 2. SUCCEEDED upgrades to verified + paid (and duplicate event.id is ignored)
    const succeededEvent = {
      id: newId("WH_EVT"),
      event_type: "PAYMENT.PAYOUTS-ITEM.SUCCEEDED",
      resource: {
        payout_batch_id: batchId,
        payout_item_id: itemId,
        transaction_id: txId,
        payout_item: { sender_item_id: refId },
      },
    }
    expect((await sendWebhook(org.id, succeededEvent)).status).toBe(200)
    expect((await sendWebhook(org.id, succeededEvent)).status).toBe(200)

    const [afterSucceeded] = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.id, rec.id))
    expect(afterSucceeded).toMatchObject({
      verificationStatus: "verified",
      externalRewardId: txId,
      externalOrderId: batchId,
      failureReason: null,
    })
    expect(afterSucceeded.paidAt).toBeTruthy()
    expect(afterSucceeded.verifiedAt).toBeTruthy()

    const [updatedInv] = await db
      .select()
      .from(affiliateInvoice)
      .where(eq(affiliateInvoice.id, inv.id))
    expect(updatedInv).toMatchObject({ status: "paid", unpaidAmount: "0.00" })
  })

  it("marks DENIED as failed using payout_item_id fallback and leaves invoice unpaid", async () => {
    const { org } = await setupPaypalOrg()
    const { rec, inv, refId } = await seedPendingRecord(org.id, "45.00")
    vi.stubGlobal("fetch", mockPaypalFetch({ verifyStatus: "SUCCESS" }))

    const itemId = newId("ITEM")
    const res = await sendWebhook(org.id, {
      id: newId("WH_EVT"),
      event_type: "PAYMENT.PAYOUTS-ITEM.DENIED",
      resource: {
        payout_batch_id: newId("PPBATCH"),
        payout_item_id: itemId,
        payout_item: { sender_item_id: refId },
        errors: { message: "Receiver account restricted" },
      },
    })
    expect(res.status).toBe(200)

    const [updatedRec] = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.id, rec.id))
    expect(updatedRec).toMatchObject({
      verificationStatus: "failed",
      failureReason: "Receiver account restricted",
      externalRewardId: itemId,
      paidAt: null,
    })

    const [updatedInv] = await db
      .select()
      .from(affiliateInvoice)
      .where(eq(affiliateInvoice.id, inv.id))
    expect(updatedInv.status).toBe("pending")
  })
})

describe("POST /api/internal/auto-payouts (PayPal due org)", () => {
  it("executes due PayPal auto-payout org and advances nextPayoutAt", async () => {
    vi.stubEnv("INTERNAL_SECRET", "cron-secret")
    const { org } = await setupPaypalOrg({
      autoPayoutEnabled: true,
      nextPayoutAt: addDays(new Date(), -1),
    })
    await addEligibleAff(org.id, "cron@paypal.test", "50.00")
    vi.stubGlobal("fetch", mockPaypalFetch())

    const res = await autoPayoutsPOST(
      new NextRequest("http://localhost:3000/api/internal/auto-payouts", {
        method: "POST",
        headers: { "x-internal-secret": "cron-secret" },
      }),
      { params: Promise.resolve({}) }
    )
    expect(res.status).toBe(200)
    const body = await res.json()
    const ppResult = body.results.find(
      (r: any) => r.provider === "paypal" && r.orgId === org.id
    )
    expect(ppResult?.status).toBe("sent")

    const [acct] = await db
      .select()
      .from(organizationPaypalAccount)
      .where(eq(organizationPaypalAccount.orgId, org.id))
    expect(acct.nextPayoutAt?.toISOString()).toBe(
      getNextFirstOfMonthUtc().toISOString()
    )
  })
})
