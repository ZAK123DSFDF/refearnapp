import { describe, it, expect } from "vitest"
import { addDays } from "date-fns"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliateInvoice,
  affiliatePayoutMethod,
  payoutBatch,
  payoutRecord,
  payoutReference,
} from "@/db/schema"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import { createOrganizationAffiliatePayout } from "@/lib/organizationAction/createOrganizationAffiliatePayout"
import { processTremendousRewards } from "@/lib/server/internal/processTremendousRewards"
import { processTransactions } from "@/lib/server/internal/processTransactions"
import { getOrgPayoutBatches } from "@/lib/organizationAction/payoutHistoryActions"
import { getEffectivePayoutProviders } from "@/lib/server/organization/getEffectivePayoutProviders"
import { OrgAuthResult } from "@/lib/types/organization/orgAuth"
import {
  createAffiliate,
  createLink,
  createTestOrg,
  newId,
} from "../helpers/factories"

const addPayoutMethod = (
  affiliateId: string,
  provider: "tremendous" | "paypal",
  email: string,
  isDefault = true
) =>
  db.insert(affiliatePayoutMethod).values({
    affiliateId,
    provider,
    accountIdentifier: email,
    isDefault,
  })

const makeOrgAuth = (org: any, email: string): OrgAuthResult => ({
  domain: org.websiteUrl,
  param: org.referralParam,
  currency: org.currency,
  minimumPayoutThreshold: org.minimumPayoutThreshold,
  holdPeriodDays: org.holdPeriodDays,
  enabledPayoutProviders: org.enabledPayoutProviders ?? ["tremendous"],
  tremendousFeeMode: org.tremendousFeeMode ?? "sender_pays",
  userId: org.userId,
  email,
})

const insertEligibleInvoice = async (
  linkId: string,
  amount = "75.00",
  overrides: Partial<typeof affiliateInvoice.$inferInsert> = {}
) => {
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
      affiliateLinkId: linkId,
      reason: "one_time",
      status: "pending",
      holdUntil: addDays(new Date(), -10),
      ...overrides,
    })
    .returning()
  return inv
}

const invoiceById = async (id: string) => {
  const [row] = await db
    .select()
    .from(affiliateInvoice)
    .where(eq(affiliateInvoice.id, id))
  return row
}

describe("multi-provider export filtering & split_50_50 fee adjustment", () => {
  it("does not duplicate rows when an affiliate connects both Tremendous and PayPal", async () => {
    const { org, owner } = await createTestOrg({
      minimumPayoutThreshold: "20.00",
      currency: "USD",
      enabledPayoutProviders: ["tremendous", "paypal"],
      tremendousFeeMode: "sender_pays",
    })
    const auth = makeOrgAuth(org, owner.email)

    const bothAff = await createAffiliate(org.id)
    const tremOnlyAff = await createAffiliate(org.id)
    const ppOnlyAff = await createAffiliate(org.id)

    await addPayoutMethod(bothAff.id, "tremendous", "both@trem.test", true)
    await addPayoutMethod(bothAff.id, "paypal", "both@pp.test", false)
    await addPayoutMethod(tremOnlyAff.id, "tremendous", "trem@trem.test", true)
    await addPayoutMethod(ppOnlyAff.id, "paypal", "pp@pp.test", true)

    await insertEligibleInvoice(
      (await createLink(org.id, bothAff.id)).id,
      "60.00"
    )
    await insertEligibleInvoice(
      (await createLink(org.id, tremOnlyAff.id)).id,
      "50.00"
    )
    await insertEligibleInvoice(
      (await createLink(org.id, ppOnlyAff.id)).id,
      "40.00"
    )

    // TABLE mode: exactly 3 unique rows
    const tableRes = await getAffiliatePayoutData("TABLE", auth, org.id)
    expect(tableRes.ok).toBe(true)
    if (tableRes.ok && tableRes.data.mode === "TABLE") {
      expect(tableRes.data.rows).toHaveLength(3)
      const bothRow = tableRes.data.rows.find((r) => r.id === bothAff.id)
      expect(bothRow?.name).toBe(bothAff.name)
      expect(bothRow?.tremendousEmail).toBe("both@trem.test")
      expect(bothRow?.paypalEmail).toBe("both@pp.test")
    }

    // EXPORT tremendous: both + tremOnly (includes non-PayPal affiliate!)
    const tremExport = await getAffiliatePayoutData(
      "EXPORT",
      auth,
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
    expect(tremExport.ok).toBe(true)
    if (tremExport.ok && tremExport.data.mode === "EXPORT") {
      expect(
        Object.fromEntries(
          tremExport.data.rows.map((r) => [r.tremendousEmail, r.unpaid])
        )
      ).toEqual({
        "both@trem.test": 60,
        "trem@trem.test": 50,
      })
    }

    // EXPORT paypal: both + ppOnly
    const ppExport = await getAffiliatePayoutData(
      "EXPORT",
      auth,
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
    expect(ppExport.ok).toBe(true)
    if (ppExport.ok && ppExport.data.mode === "EXPORT") {
      expect(
        Object.fromEntries(
          ppExport.data.rows.map((r) => [r.paypalEmail, r.unpaid])
        )
      ).toEqual({
        "both@pp.test": 60,
        "pp@pp.test": 40,
      })
    }
  })

  it("applies split_50_50 capped gross-up only on Tremendous export", async () => {
    const { org, owner } = await createTestOrg({
      minimumPayoutThreshold: "20.00",
      currency: "USD",
      tremendousFeeMode: "split_50_50",
    })
    const auth = makeOrgAuth(org, owner.email)

    const affSmall = await createAffiliate(org.id)
    const affLarge = await createAffiliate(org.id)
    await addPayoutMethod(affSmall.id, "tremendous", "small@trem.test")
    await addPayoutMethod(affLarge.id, "tremendous", "large@trem.test")

    // $75 → +$2.25 = $77.25 | $1000 → capped at $25/2 = +$12.50 = $1012.50
    await insertEligibleInvoice(
      (await createLink(org.id, affSmall.id)).id,
      "75.00"
    )
    await insertEligibleInvoice(
      (await createLink(org.id, affLarge.id)).id,
      "1000.00"
    )

    const res = await getAffiliatePayoutData(
      "EXPORT",
      auth,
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
    expect(res.ok).toBe(true)
    if (res.ok && res.data.mode === "EXPORT") {
      expect(
        Object.fromEntries(
          res.data.rows.map((r) => [r.tremendousEmail, r.unpaid])
        )
      ).toEqual({
        "small@trem.test": 77.25,
        "large@trem.test": 1012.5,
      })
    }
  })
})

describe("createOrganizationAffiliatePayout (CSV download purity)", () => {
  it("stores payout_reference metadata without creating payout_batch or payout_record rows", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)

    const refs = await createOrganizationAffiliatePayout({
      orgId: org.id,
      affiliateIds: [aff.id],
      isUnpaid: false,
      months: [{ year: 2026, month: 4 }],
      provider: "tremendous",
      items: [{ affiliateId: aff.id, amount: 77.25, currency: "USD" }],
    })

    expect(refs).toHaveLength(1)
    const [refRow] = await db
      .select()
      .from(payoutReference)
      .where(eq(payoutReference.refId, refs[0].refId))
    expect(refRow).toMatchObject({
      orgId: org.id,
      affiliateId: aff.id,
      provider: "tremendous",
      expectedAmount: "77.25",
      currency: "USD",
    })

    expect(
      await db.select().from(payoutBatch).where(eq(payoutBatch.orgId, org.id))
    ).toHaveLength(0)
    expect(
      await db.select().from(payoutRecord).where(eq(payoutRecord.orgId, org.id))
    ).toHaveLength(0)
  })
})

describe("processTremendousRewards (CSV upload reconciliation)", () => {
  it("creates one batch for shared Order ID, attaches Ref ID + Reward ID, marks eligible invoices paid, and skips duplicates on re-upload", async () => {
    const { org } = await createTestOrg({ currency: "USD" })
    const aff1 = await createAffiliate(org.id)
    const aff2 = await createAffiliate(org.id)
    await addPayoutMethod(aff1.id, "tremendous", "one@refearnapp.com")
    await addPayoutMethod(aff2.id, "tremendous", "two@refearnapp.com")

    const link1 = await createLink(org.id, aff1.id)
    const link2 = await createLink(org.id, aff2.id)
    const inv1 = await insertEligibleInvoice(link1.id, "50.00")
    const inv1Held = await insertEligibleInvoice(link1.id, "40.00", {
      holdUntil: addDays(new Date(), 20),
    })
    const inv2 = await insertEligibleInvoice(link2.id, "75.00")

    const refs = await createOrganizationAffiliatePayout({
      orgId: org.id,
      affiliateIds: [aff1.id, aff2.id],
      isUnpaid: false,
      months: [],
      provider: "tremendous",
      items: [
        { affiliateId: aff1.id, amount: 50, currency: "USD" },
        { affiliateId: aff2.id, amount: 75, currency: "USD" },
      ],
    })
    const refMap = Object.fromEntries(refs.map((r) => [r.affiliateId, r.refId]))

    const sharedOrderId = newId("ORD")
    const rew1 = newId("REW")
    const rew2 = newId("REW")
    const unknownRew = newId("REW")

    const payload = [
      {
        rewardId: rew1,
        orderId: sharedOrderId,
        amount: 50,
        currencyCode: "USD",
        recipientName: aff1.name,
        recipientEmail: "one@refearnapp.com",
        recipientPhone: null,
        deliveryType: "Email",
        createdAtRaw: "2026-12-23 23:49:03 UTC",
      },
      {
        rewardId: rew2,
        orderId: sharedOrderId,
        amount: 75,
        currencyCode: "USD",
        recipientName: aff2.name,
        recipientEmail: "two@refearnapp.com",
        recipientPhone: null,
        deliveryType: "Email",
        createdAtRaw: "2026-12-23 23:49:03 UTC",
      },
      {
        rewardId: unknownRew,
        orderId: sharedOrderId,
        amount: 20,
        currencyCode: "USD",
        recipientName: "Ghost",
        recipientEmail: "ghost@unknown.test",
        recipientPhone: null,
        deliveryType: "Email",
        createdAtRaw: "2026-12-23 23:49:03 UTC",
      },
    ]

    const first = await processTremendousRewards(org.id, payload)
    expect(first).toMatchObject({
      total: 3,
      recorded: 2,
      skippedAlreadyProcessed: 0,
      unmatched: 1,
      updatedInvoices: 2,
    })
    expect(first.batchId).toBeTruthy()

    // Eligible invoices marked paid; held invoice untouched
    expect(await invoiceById(inv1.id)).toMatchObject({
      status: "paid",
      unpaidAmount: "0.00",
    })
    expect(await invoiceById(inv2.id)).toMatchObject({
      status: "paid",
      unpaidAmount: "0.00",
    })
    expect(await invoiceById(inv1Held.id)).toMatchObject({
      status: "pending",
      unpaidAmount: "40.00",
    })

    // Payout history group carries Ref ID, Reward ID, and shared Order ID
    const batches = await getOrgPayoutBatches(org.id)
    expect(batches).toHaveLength(1)
    expect(batches[0]).toMatchObject({
      provider: "tremendous",
      totalAmount: 125,
      itemCount: 2,
      paidCount: 2,
      failedCount: 0,
      pendingCount: 0,
    })
    const rec1 = batches[0].records.find((r) => r.externalRewardId === rew1)
    expect(rec1).toMatchObject({
      refId: refMap[aff1.id],
      externalOrderId: sharedOrderId,
      verificationStatus: "unverified",
    })

    // Re-upload exact same report → idempotent (0 new batches, 2 skipped)
    const second = await processTremendousRewards(org.id, payload)
    expect(second).toMatchObject({
      recorded: 0,
      skippedAlreadyProcessed: 2,
      unmatched: 1,
      batchId: null,
    })
    expect(await getOrgPayoutBatches(org.id)).toHaveLength(1)
  })
})

describe("processTransactions (PayPal batch mode)", () => {
  it("records Completed, Failed, and Unclaimed rows and upgrades Unclaimed → Completed on re-upload", async () => {
    const { org } = await createTestOrg({ currency: "USD" })
    const affPaid = await createAffiliate(org.id)
    const affFailed = await createAffiliate(org.id)
    const affUnclaimed = await createAffiliate(org.id)

    const invPaid = await insertEligibleInvoice(
      (await createLink(org.id, affPaid.id)).id,
      "60.00"
    )
    const invFailed = await insertEligibleInvoice(
      (await createLink(org.id, affFailed.id)).id,
      "45.00"
    )
    const invUnclaimed = await insertEligibleInvoice(
      (await createLink(org.id, affUnclaimed.id)).id,
      "30.00"
    )

    const refs = await createOrganizationAffiliatePayout({
      orgId: org.id,
      affiliateIds: [affPaid.id, affFailed.id, affUnclaimed.id],
      isUnpaid: false,
      months: [],
      provider: "paypal",
      items: [
        { affiliateId: affPaid.id, amount: 60, currency: "USD" },
        { affiliateId: affFailed.id, amount: 45, currency: "USD" },
        { affiliateId: affUnclaimed.id, amount: 30, currency: "USD" },
      ],
    })
    const refByAff = Object.fromEntries(
      refs.map((r) => [r.affiliateId, r.refId])
    )

    const txPaid = newId("TX")
    const txFailed = newId("TX")
    const txUnclaimed = newId("TX")
    const batchOrderId = newId("PPBATCH")

    const first = await processTransactions(
      [
        {
          Unique_Identifier: refByAff[affPaid.id],
          Recipient: "paid@paypal.test",
          Status: "Completed",
          Amount: 60,
          Transaction_ID: txPaid,
          Currency: "USD",
        },
        {
          Unique_Identifier: refByAff[affFailed.id],
          Recipient: "failed@paypal.test",
          Status: "Denied",
          Amount: 45,
          Transaction_ID: txFailed,
          Currency: "USD",
        },
        {
          Unique_Identifier: refByAff[affUnclaimed.id],
          Recipient: "unclaimed@paypal.test",
          Status: "Unclaimed",
          Amount: 30,
          Transaction_ID: txUnclaimed,
          Currency: "USD",
        },
      ],
      { orgId: org.id, orderId: batchOrderId }
    )

    expect(first).toEqual({
      recorded: 3,
      paid: 1,
      failed: 1,
      pending: 1,
      skipped: 0,
    })

    // Only Completed invoice is paid; Failed & Unclaimed stay unpaid for retry
    expect((await invoiceById(invPaid.id)).status).toBe("paid")
    expect((await invoiceById(invFailed.id)).status).toBe("pending")
    expect((await invoiceById(invUnclaimed.id)).status).toBe("pending")

    const batches = await getOrgPayoutBatches(org.id)
    expect(batches).toHaveLength(1)
    expect(batches[0]).toMatchObject({
      provider: "paypal",
      itemCount: 3,
      paidCount: 1,
      failedCount: 1,
      pendingCount: 1,
    })
    const deniedRec = batches[0].records.find(
      (r) => r.externalRewardId === txFailed
    )
    expect(deniedRec).toMatchObject({
      verificationStatus: "failed",
      failureReason: "Denied",
      externalOrderId: batchOrderId,
    })

    // Re-upload: Paid row is skipped; Unclaimed row upgrades to Completed!
    const second = await processTransactions(
      [
        {
          Unique_Identifier: refByAff[affPaid.id],
          Recipient: "paid@paypal.test",
          Status: "Completed",
          Amount: 60,
          Transaction_ID: txPaid,
          Currency: "USD",
        },
        {
          Unique_Identifier: refByAff[affUnclaimed.id],
          Recipient: "unclaimed@paypal.test",
          Status: "Completed",
          Amount: 30,
          Transaction_ID: txUnclaimed,
          Currency: "USD",
        },
      ],
      { orgId: org.id, orderId: batchOrderId }
    )

    expect(second).toEqual({
      recorded: 0,
      paid: 1,
      failed: 0,
      pending: 0,
      skipped: 1,
    })
    expect((await invoiceById(invUnclaimed.id)).status).toBe("paid")

    const updatedBatches = await getOrgPayoutBatches(org.id)
    expect(updatedBatches).toHaveLength(1)
    expect(updatedBatches[0]).toMatchObject({
      paidCount: 2,
      failedCount: 1,
      pendingCount: 0,
    })
  })

  it("uses payout_reference currency for both batch and record when CSV Currency is omitted", async () => {
    const { org } = await createTestOrg({ currency: "EUR" })
    const aff = await createAffiliate(org.id)
    await insertEligibleInvoice((await createLink(org.id, aff.id)).id, "100.00")

    const [ref] = await createOrganizationAffiliatePayout({
      orgId: org.id,
      affiliateIds: [aff.id],
      isUnpaid: false,
      months: [],
      provider: "paypal",
      items: [{ affiliateId: aff.id, amount: 80, currency: "EUR" }],
    })

    const res = await processTransactions(
      [
        {
          Unique_Identifier: ref.refId,
          Recipient: "eur@paypal.test",
          Status: "Completed",
          Amount: 80,
          Transaction_ID: newId("TX"),
          // Currency intentionally omitted
        },
      ],
      { orgId: org.id, orderId: newId("PPBATCH") }
    )

    expect(res).toMatchObject({ recorded: 1, paid: 1 })
    const batches = await getOrgPayoutBatches(org.id)
    expect(batches[0].currency).toBe("EUR")
    expect(batches[0].records[0].currency).toBe("EUR")
  })
})

describe("getEffectivePayoutProviders", () => {
  it("keeps disabled PayPal visible when an active affiliate has a saved PayPal email, and hides it otherwise", async () => {
    const { org } = await createTestOrg({
      enabledPayoutProviders: ["tremendous"],
    })
    expect(await getEffectivePayoutProviders(org.id)).toEqual(["tremendous"])

    // Whitespace-only identifier or suspended affiliate should NOT reveal PayPal
    const blankAff = await createAffiliate(org.id)
    await addPayoutMethod(blankAff.id, "paypal", "   ")
    const suspendedAff = await createAffiliate(org.id)
    await db
      .update(affiliate)
      .set({ status: "suspended" })
      .where(eq(affiliate.id, suspendedAff.id))
    await addPayoutMethod(suspendedAff.id, "paypal", "susp@paypal.test")
    expect(await getEffectivePayoutProviders(org.id)).toEqual(["tremendous"])

    // Active affiliate with real PayPal email → PayPal stays visible in Payouts table
    const activeAff = await createAffiliate(org.id)
    await addPayoutMethod(activeAff.id, "paypal", "active@paypal.test")
    expect(await getEffectivePayoutProviders(org.id)).toEqual([
      "tremendous",
      "paypal",
    ])
  })
})
