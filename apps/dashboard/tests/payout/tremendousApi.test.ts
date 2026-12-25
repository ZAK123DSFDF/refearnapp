import crypto from "node:crypto"
import { describe, it, expect, vi, afterEach } from "vitest"
import { addDays } from "date-fns"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  affiliatePayoutMethod,
  organizationTremendousAccount,
  payoutBatch,
  payoutRecord,
  payoutReference,
} from "@/db/schema"
import { encrypt } from "@/lib/server/encryption"
import {
  executeTremendousPayout,
  getNextFirstOfMonthUtc,
} from "@/lib/server/tremendous/executeTremendousPayout"
import { POST as tremendousWebhookPOST } from "@/app/api/webhooks/tremendous/[orgId]/route"
import { POST as autoPayoutsPOST } from "@/app/api/internal/auto-payouts/route"
import {
  createAffiliate,
  createLink,
  createTestOrg,
  newId,
} from "../helpers/factories"
import { NextRequest } from "next/server"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const signWebhook = (body: string, secret: string) =>
  `sha256=${crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex")}`

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const setupTremendousOrg = async (
  overrides: Partial<typeof organizationTremendousAccount.$inferInsert> = {}
) => {
  const { org, owner } = await createTestOrg({
    currency: "USD",
    minimumPayoutThreshold: "20.00",
    enabledPayoutProviders: ["tremendous"],
    tremendousFeeMode: "sender_pays",
  })
  const webhookSecret = newId("whsec")
  await db.insert(organizationTremendousAccount).values({
    orgId: org.id,
    encryptedApiKey: encrypt("TEST_vitest_key"),
    encryptedWebhookSecret: encrypt(webhookSecret),
    webhookId: newId("wh"),
    campaignId: "CAMP_TEST",
    environment: "sandbox",
    ...overrides,
  })
  return { org, owner, webhookSecret }
}

const addEligibleAff = async (
  orgId: string,
  email: string,
  amount = "50.00"
) => {
  const aff = await createAffiliate(orgId)
  await db.insert(affiliatePayoutMethod).values({
    affiliateId: aff.id,
    provider: "tremendous",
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

const sendWebhook = (
  orgId: string,
  payload: unknown,
  signature: string | null
) => {
  const rawBody = JSON.stringify(payload)
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (signature !== null) {
    headers["tremendous-webhook-signature"] = signature
  }
  const req = new NextRequest(
    `http://localhost:3000/api/webhooks/tremendous/${orgId}`,
    { method: "POST", headers, body: rawBody }
  )
  return tremendousWebhookPOST(req, {
    params: Promise.resolve({ orgId }),
  })
}

describe("executeTremendousPayout", () => {
  it("submits 1 order per affiliate under 1 batch and uses payoutRecord.id as external_id", async () => {
    const { org } = await setupTremendousOrg()
    const a1 = await addEligibleAff(org.id, "a1@refearnapp.com", "50.00")
    const a2 = await addEligibleAff(org.id, "a2@refearnapp.com", "75.00")

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body))
      expect(parsed.rewards).toHaveLength(1) // Tremendous requires 1 reward per order
      const rw = parsed.rewards[0]
      return jsonRes({
        order: {
          id: newId("ORD"),
          external_id: parsed.external_id,
          status: "EXECUTED",
          rewards: [
            {
              id: newId("REW"),
              value: rw.value,
              recipient: rw.recipient,
              delivery: { method: "EMAIL", status: "PENDING" },
            },
          ],
        },
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const result = await executeTremendousPayout(org.id)
    expect(result).toMatchObject({
      status: "sent",
      count: 2,
      failedCount: 0,
      totalAmount: 125,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)

    const recs = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.batchId, result.batchId!))
    expect(recs).toHaveLength(2)
    for (const r of recs) {
      expect(r.externalOrderId).toBeTruthy()
      expect(r.externalRewardId).toBeTruthy()
      expect(r.verificationStatus).toBe("unverified")
      expect(r.paidAt).toBeNull()
    }

    // external_id sent for each order matches a real payoutRecord.id
    const sentExtIds = fetchMock.mock.calls.map(
      (c) => JSON.parse(String(c[1]?.body)).external_id
    )
    expect(new Set(sentExtIds)).toEqual(new Set(recs.map((r) => r.id)))

    // Invoices remain unpaid until delivery succeeds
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

  it("handles partial failures without blocking succeeding affiliates", async () => {
    const { org } = await setupTremendousOrg()
    await addEligibleAff(org.id, "good@refearnapp.com", "50.00")
    await addEligibleAff(org.id, "bad@refearnapp.com", "60.00")

    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body))
      const rw = parsed.rewards[0]
      if (rw.recipient.email === "bad@refearnapp.com") {
        return jsonRes({ errors: { message: "Invalid recipient" } }, 422)
      }
      return jsonRes({
        order: {
          id: newId("ORD"),
          status: "EXECUTED",
          rewards: [
            {
              id: newId("REW"),
              value: rw.value,
              recipient: rw.recipient,
              delivery: { method: "EMAIL", status: "SUCCEEDED" },
            },
          ],
        },
      })
    })
    vi.stubGlobal("fetch", fetchMock)

    const result = await executeTremendousPayout(org.id)
    expect(result).toMatchObject({
      status: "sent",
      count: 1,
      failedCount: 1,
      error: "Invalid recipient",
    })

    const recs = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.batchId, result.batchId!))
    expect(
      recs.filter((r) => r.verificationStatus === "verified")
    ).toHaveLength(1)
    expect(recs.filter((r) => r.verificationStatus === "failed")).toHaveLength(
      1
    )
  })

  it("short-circuits immediately on 402 insufficient balance", async () => {
    const { org } = await setupTremendousOrg()
    await addEligibleAff(org.id, "one@refearnapp.com", "50.00")
    await addEligibleAff(org.id, "two@refearnapp.com", "60.00")

    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonRes(
          { errors: { message: "Insufficient Tremendous balance." } },
          402
        )
      )
    vi.stubGlobal("fetch", fetchMock)

    const result = await executeTremendousPayout(org.id)
    expect(result.status).toBe("config_error")
    expect(result.failedCount).toBe(2)
    expect(fetchMock).toHaveBeenCalledTimes(1) // did not spam the 2nd affiliate

    const [acct] = await db
      .select()
      .from(organizationTremendousAccount)
      .where(eq(organizationTremendousAccount.orgId, org.id))
    expect(acct.lastPayoutError).toBe("Insufficient Tremendous balance.")
  })

  it("returns skipped_empty without calling fetch when no affiliates qualify", async () => {
    const { org } = await setupTremendousOrg()
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    const result = await executeTremendousPayout(org.id)
    expect(result).toEqual({
      status: "skipped_empty",
      count: 0,
      totalAmount: 0,
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("POST /api/webhooks/tremendous/[orgId]", () => {
  const seedPendingRecord = async (orgId: string, amount = "50.00") => {
    const { aff, inv } = await addEligibleAff(
      orgId,
      "hook@refearnapp.com",
      amount
    )
    const refId = newId("RF").slice(0, 8)
    const rewardId = newId("REW")
    const [batch] = await db
      .insert(payoutBatch)
      .values({
        orgId,
        provider: "tremendous",
        totalAmount: amount,
        currency: "USD",
        itemCount: 1,
      })
      .returning()
    await db.insert(payoutReference).values({
      refId,
      orgId,
      affiliateId: aff.id,
      provider: "tremendous",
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
        provider: "tremendous",
        amount,
        currency: "USD",
        verificationStatus: "unverified",
        externalOrderId: newId("ORD"),
        externalRewardId: rewardId,
      })
      .returning()
    return { rec, inv, rewardId }
  }

  it("rejects missing signature (400) and invalid signature (401)", async () => {
    const { org } = await setupTremendousOrg()
    const payload = { uuid: newId("u"), event: "REWARDS.DELIVERY.SUCCEEDED" }

    expect((await sendWebhook(org.id, payload, null)).status).toBe(400)
    expect((await sendWebhook(org.id, payload, "sha256=deadbeef")).status).toBe(
      401
    )
  })

  it("verifies REWARDS.DELIVERY.SUCCEEDED, marks invoice paid, and deduplicates repeat uuid", async () => {
    const { org, webhookSecret } = await setupTremendousOrg()
    const { rec, inv, rewardId } = await seedPendingRecord(org.id, "50.00")

    const payload = {
      uuid: newId("evt"),
      event: "REWARDS.DELIVERY.SUCCEEDED",
      payload: { resource: { id: rewardId, type: "rewards" } },
    }
    const sig = signWebhook(JSON.stringify(payload), webhookSecret)

    expect((await sendWebhook(org.id, payload, sig)).status).toBe(200)
    expect((await sendWebhook(org.id, payload, sig)).status).toBe(200) // duplicate

    const [updatedRec] = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.id, rec.id))
    expect(updatedRec.verificationStatus).toBe("verified")
    expect(updatedRec.paidAt).toBeTruthy()
    expect(updatedRec.verifiedAt).toBeTruthy()

    const [updatedInv] = await db
      .select()
      .from(affiliateInvoice)
      .where(eq(affiliateInvoice.id, inv.id))
    expect(updatedInv).toMatchObject({ status: "paid", unpaidAmount: "0.00" })
  })

  it("marks REWARDS.DELIVERY.FAILED as failed and leaves invoice unpaid", async () => {
    const { org, webhookSecret } = await setupTremendousOrg()
    const { rec, inv, rewardId } = await seedPendingRecord(org.id, "50.00")

    const payload = {
      uuid: newId("evt"),
      event: "REWARDS.DELIVERY.FAILED",
      payload: {
        resource: { id: rewardId, type: "rewards" },
        meta: { reason: "Mailbox bounced" },
      },
    }
    const sig = signWebhook(JSON.stringify(payload), webhookSecret)
    expect((await sendWebhook(org.id, payload, sig)).status).toBe(200)

    const [updatedRec] = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.id, rec.id))
    expect(updatedRec).toMatchObject({
      verificationStatus: "failed",
      failureReason: "Mailbox bounced",
      paidAt: null,
    })

    const [updatedInv] = await db
      .select()
      .from(affiliateInvoice)
      .where(eq(affiliateInvoice.id, inv.id))
    expect(updatedInv.status).toBe("pending")
  })

  it("acks unknown/simulated reward IDs with 200", async () => {
    const { org, webhookSecret } = await setupTremendousOrg()
    const payload = {
      uuid: newId("evt"),
      event: "REWARDS.DELIVERY.SUCCEEDED",
      payload: { resource: { id: "SIMULATED_REW", type: "rewards" } },
    }
    const sig = signWebhook(JSON.stringify(payload), webhookSecret)
    expect((await sendWebhook(org.id, payload, sig)).status).toBe(200)
  })
})

describe("POST /api/internal/auto-payouts", () => {
  const callCron = (secret?: string) =>
    autoPayoutsPOST(
      new NextRequest("http://localhost:3000/api/internal/auto-payouts", {
        method: "POST",
        headers: secret ? { "x-internal-secret": secret } : {},
      }),
      { params: Promise.resolve({}) }
    )

  it("rejects missing or invalid x-internal-secret with 401", async () => {
    vi.stubEnv("INTERNAL_SECRET", "super-secret-cron")
    expect((await callCron()).status).toBe(401)
    expect((await callCron("wrong")).status).toBe(401)
  })

  it("processes only due orgs, advances nextPayoutAt on success, and keeps due on transient 500", async () => {
    vi.stubEnv("INTERNAL_SECRET", "super-secret-cron")

    const dueOk = await setupTremendousOrg({
      autoPayoutEnabled: true,
      nextPayoutAt: addDays(new Date(), -1),
    })
    const dueFail = await setupTremendousOrg({
      autoPayoutEnabled: true,
      nextPayoutAt: addDays(new Date(), -1),
    })
    const future = await setupTremendousOrg({
      autoPayoutEnabled: true,
      nextPayoutAt: addDays(new Date(), 10),
    })
    const disabled = await setupTremendousOrg({
      autoPayoutEnabled: false,
      nextPayoutAt: addDays(new Date(), -1),
    })

    await addEligibleAff(dueOk.org.id, "ok@refearnapp.com", "50.00")
    await addEligibleAff(dueFail.org.id, "fail@refearnapp.com", "50.00")
    await addEligibleAff(future.org.id, "future@refearnapp.com", "50.00")
    await addEligibleAff(disabled.org.id, "off@refearnapp.com", "50.00")

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (_url, init) => {
        const parsed = JSON.parse(String(init?.body))
        const rw = parsed.rewards[0]
        if (rw.recipient.email === "fail@refearnapp.com") {
          return jsonRes({ message: "Upstream 500" }, 500)
        }
        return jsonRes({
          order: {
            id: newId("ORD"),
            status: "EXECUTED",
            rewards: [
              {
                id: newId("REW"),
                value: rw.value,
                recipient: rw.recipient,
                delivery: { method: "EMAIL", status: "PENDING" },
              },
            ],
          },
        })
      })
    )

    const res = await callCron("super-secret-cron")
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.ok).toBe(true)

    const okResult = body.results.find((r: any) => r.orgId === dueOk.org.id)
    const failResult = body.results.find((r: any) => r.orgId === dueFail.org.id)
    expect(okResult?.status).toBe("sent")
    expect(failResult?.status).toBe("transient_error")
    expect(
      body.results.find((r: any) => r.orgId === future.org.id)
    ).toBeUndefined()
    expect(
      body.results.find((r: any) => r.orgId === disabled.org.id)
    ).toBeUndefined()

    const expectedNext = getNextFirstOfMonthUtc().toISOString()
    const [okAcct] = await db
      .select()
      .from(organizationTremendousAccount)
      .where(eq(organizationTremendousAccount.orgId, dueOk.org.id))
    const [failAcct] = await db
      .select()
      .from(organizationTremendousAccount)
      .where(eq(organizationTremendousAccount.orgId, dueFail.org.id))

    expect(okAcct.nextPayoutAt?.toISOString()).toBe(expectedNext)
    expect(failAcct.nextPayoutAt!.getTime()).toBeLessThan(Date.now())
  })
})
