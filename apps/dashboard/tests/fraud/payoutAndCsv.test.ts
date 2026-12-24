import { describe, it, expect } from "vitest"
import { addDays } from "date-fns"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  affiliatePayoutMethod,
  payoutReference,
  payoutReferencePeriods,
} from "@/db/schema"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import { getAffiliatePayoutBulkData } from "@/lib/server/affiliate/getAffiliatePayoutBulkData"
import { processTransactions } from "@/lib/server/internal/processTransactions"
import { OrgAuthResult } from "@/lib/types/organization/orgAuth"
import {
  createAffiliate,
  createLink,
  createTestOrg,
} from "../helpers/factories"

const addPaypal = (affiliateId: string, email: string) =>
  db.insert(affiliatePayoutMethod).values({
    affiliateId,
    provider: "paypal",
    accountIdentifier: email,
    isDefault: true,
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

describe("payout export filtering & CSV reconciliation", () => {
  it("EXPORT includes only eligible past-hold unpaid >= minimum threshold with PayPal email", async () => {
    const { org, owner } = await createTestOrg({
      minimumPayoutThreshold: "20.00",
      holdPeriodDays: 30,
      currency: "USD",
    })
    const auth = makeOrgAuth(org, owner.email)

    const mixedAff = await createAffiliate(org.id)
    const heldAff = await createAffiliate(org.id)
    const belowAff = await createAffiliate(org.id)
    const noPaypalAff = await createAffiliate(org.id)
    const approvedAff = await createAffiliate(org.id)
    const rejectedAff = await createAffiliate(org.id)

    await addPaypal(mixedAff.id, "mixed@paypal.test")
    await addPaypal(heldAff.id, "held@paypal.test")
    await addPaypal(belowAff.id, "below@paypal.test")
    await addPaypal(approvedAff.id, "approved@paypal.test")
    await addPaypal(rejectedAff.id, "rejected@paypal.test")

    const mixedLink = await createLink(org.id, mixedAff.id)
    const heldLink = await createLink(org.id, heldAff.id)
    const belowLink = await createLink(org.id, belowAff.id)
    const noPaypalLink = await createLink(org.id, noPaypalAff.id)
    const approvedLink = await createLink(org.id, approvedAff.id)
    const rejectedLink = await createLink(org.id, rejectedAff.id)

    const past = addDays(new Date(), -10)
    const future = addDays(new Date(), 15)

    await db.insert(affiliateInvoice).values([
      // mixedAff: $50 eligible + $40 held + $30 flagged + $25 refunded → export MUST be $50
      {
        paymentProvider: "stripe",
        customerId: "c1",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: mixedLink.id,
        reason: "one_time",
        status: "pending",
        holdUntil: past,
      },
      {
        paymentProvider: "stripe",
        customerId: "c2",
        amount: "80.00",
        currency: "USD",
        commission: "40.00",
        paidAmount: "0.00",
        unpaidAmount: "40.00",
        affiliateLinkId: mixedLink.id,
        reason: "one_time",
        status: "pending",
        holdUntil: future,
      },
      {
        paymentProvider: "stripe",
        customerId: "c3",
        amount: "60.00",
        currency: "USD",
        commission: "30.00",
        paidAmount: "0.00",
        unpaidAmount: "30.00",
        affiliateLinkId: mixedLink.id,
        reason: "one_time",
        status: "flagged",
        suspicionScore: 80,
        holdUntil: past,
      },
      {
        paymentProvider: "stripe",
        customerId: "c4",
        amount: "50.00",
        currency: "USD",
        commission: "25.00",
        paidAmount: "0.00",
        unpaidAmount: "25.00",
        affiliateLinkId: mixedLink.id,
        reason: "one_time",
        status: "pending",
        holdUntil: past,
        refundedAt: past,
      },
      // heldAff: excluded
      {
        paymentProvider: "stripe",
        customerId: "c5",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: heldLink.id,
        reason: "one_time",
        status: "pending",
        holdUntil: future,
      },
      // belowAff: $15 < $20 threshold → excluded
      {
        paymentProvider: "stripe",
        customerId: "c6",
        amount: "30.00",
        currency: "USD",
        commission: "15.00",
        paidAmount: "0.00",
        unpaidAmount: "15.00",
        affiliateLinkId: belowLink.id,
        reason: "one_time",
        status: "pending",
        holdUntil: past,
      },
      // noPaypalAff: excluded
      {
        paymentProvider: "stripe",
        customerId: "c7",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: noPaypalLink.id,
        reason: "one_time",
        status: "pending",
        holdUntil: past,
      },
      // approvedAff: included ($45)
      {
        paymentProvider: "stripe",
        customerId: "c8",
        amount: "90.00",
        currency: "USD",
        commission: "45.00",
        paidAmount: "0.00",
        unpaidAmount: "45.00",
        affiliateLinkId: approvedLink.id,
        reason: "one_time",
        status: "approved",
        suspicionScore: 80,
        holdUntil: past,
      },
      // rejectedAff: excluded
      {
        paymentProvider: "stripe",
        customerId: "c9",
        amount: "90.00",
        currency: "USD",
        commission: "45.00",
        paidAmount: "0.00",
        unpaidAmount: "45.00",
        affiliateLinkId: rejectedLink.id,
        reason: "one_time",
        status: "rejected",
        suspicionScore: 80,
        holdUntil: past,
      },
    ])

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
      "paypal"
    )
    expect(res.ok).toBe(true)
    if (!res.ok || res.data.mode !== "EXPORT") return

    const byPaypal = Object.fromEntries(
      res.data.rows.map((r) => [r.paypalEmail, r.unpaid])
    )
    expect(byPaypal).toEqual({
      "mixed@paypal.test": 50,
      "approved@paypal.test": 45,
    })
  })

  it("compares minimumPayoutThreshold in org currency (EUR rate 0.8)", async () => {
    const { org, owner } = await createTestOrg({
      currency: "EUR",
      minimumPayoutThreshold: "85.00", // $100 USD * 0.8 = €80 < €85
    })
    const aff = await createAffiliate(org.id)
    await addPaypal(aff.id, "eur@paypal.test")
    const link = await createLink(org.id, aff.id)

    await db.insert(affiliateInvoice).values({
      paymentProvider: "stripe",
      customerId: "c_eur",
      amount: "200.00",
      currency: "USD",
      commission: "100.00",
      paidAmount: "0.00",
      unpaidAmount: "100.00",
      affiliateLinkId: link.id,
      reason: "one_time",
      status: "pending",
      holdUntil: addDays(new Date(), -5),
    })

    await expect(
      getAffiliatePayoutData(
        "EXPORT",
        makeOrgAuth(org, owner.email),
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
    ).rejects.toMatchObject({ status: 400 })

    // Lower threshold to €80 → now passes
    const okRes = await getAffiliatePayoutData(
      "EXPORT",
      { ...makeOrgAuth(org, owner.email), minimumPayoutThreshold: "80.00" },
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
    expect(okRes.ok).toBe(true)
    if (okRes.ok && okRes.data.mode === "EXPORT") {
      expect(okRes.data.rows[0].unpaid).toBeCloseTo(80, 2)
    }
  })

  it("bulk EXPORT filters identically across selected unpaid months", async () => {
    const { org, owner } = await createTestOrg({
      minimumPayoutThreshold: "20.00",
      currency: "USD",
    })
    const aff = await createAffiliate(org.id)
    await addPaypal(aff.id, "bulk@paypal.test")
    const link = await createLink(org.id, aff.id)

    const targetDate = new Date("2026-03-15T12:00:00Z")
    await db.insert(affiliateInvoice).values([
      {
        paymentProvider: "stripe",
        customerId: "b1",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "pending",
        holdUntil: addDays(new Date(), -5),
        createdAt: targetDate,
      },
      {
        paymentProvider: "stripe",
        customerId: "b2",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "flagged",
        holdUntil: addDays(new Date(), -5),
        createdAt: targetDate,
      },
    ])

    const res = await getAffiliatePayoutBulkData(
      "EXPORT",
      makeOrgAuth(org, owner.email),
      org.id,
      [{ year: 2026, month: 3 }],
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "paypal"
    )
    expect(res.ok).toBe(true)
    if (res.ok && res.data.mode === "EXPORT") {
      expect(res.data.rows).toHaveLength(1)
      expect(res.data.rows[0].unpaid).toBe(50)
    }
  })

  it("processTransactions sets status='paid' only on eligible invoices and skips flagged/rejected/held/refunded", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    const past = addDays(new Date(), -5)
    const future = addDays(new Date(), 15)
    const invDate = new Date("2026-04-10T12:00:00Z")

    const [eligible, flagged, rejected, held, refunded, otherMonth] = await db
      .insert(affiliateInvoice)
      .values([
        {
          paymentProvider: "stripe",
          customerId: "p_elig",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "10.00",
          unpaidAmount: "40.00",
          affiliateLinkId: link.id,
          reason: "one_time",
          status: "pending",
          holdUntil: past,
          createdAt: invDate,
        },
        {
          paymentProvider: "stripe",
          customerId: "p_flag",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "0.00",
          unpaidAmount: "50.00",
          affiliateLinkId: link.id,
          reason: "one_time",
          status: "flagged",
          holdUntil: past,
          createdAt: invDate,
        },
        {
          paymentProvider: "stripe",
          customerId: "p_rej",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "0.00",
          unpaidAmount: "50.00",
          affiliateLinkId: link.id,
          reason: "one_time",
          status: "rejected",
          holdUntil: past,
          createdAt: invDate,
        },
        {
          paymentProvider: "stripe",
          customerId: "p_held",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "0.00",
          unpaidAmount: "50.00",
          affiliateLinkId: link.id,
          reason: "one_time",
          status: "pending",
          holdUntil: future,
          createdAt: invDate,
        },
        {
          paymentProvider: "stripe",
          customerId: "p_ref",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "0.00",
          unpaidAmount: "50.00",
          affiliateLinkId: link.id,
          reason: "one_time",
          status: "pending",
          holdUntil: past,
          refundedAt: past,
          createdAt: invDate,
        },
        {
          paymentProvider: "stripe",
          customerId: "p_other_mo",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "0.00",
          unpaidAmount: "50.00",
          affiliateLinkId: link.id,
          reason: "one_time",
          status: "pending",
          holdUntil: past,
          createdAt: new Date("2026-05-10T12:00:00Z"),
        },
      ])
      .returning()

    await db.insert(payoutReference).values({
      refId: "REF_TEST1",
      orgId: org.id,
      affiliateId: aff.id,
      isUnpaid: true,
    })
    await db.insert(payoutReferencePeriods).values({
      refId: "REF_TEST1",
      year: 2026,
      month: 4,
    })

    await processTransactions([
      {
        Unique_Identifier: "REF_TEST1",
        Recipient: "a@paypal.test",
        Status: "Completed",
        Amount: 40,
      },
      {
        Unique_Identifier: "REF_IGNORED",
        Recipient: "b@paypal.test",
        Status: "Failed",
        Amount: 99,
      },
    ])

    const byId = async (id: string) => {
      const [row] = await db
        .select()
        .from(affiliateInvoice)
        .where(eq(affiliateInvoice.id, id))
      return row
    }

    expect(await byId(eligible.id)).toMatchObject({
      status: "paid",
      paidAmount: "50.00",
      unpaidAmount: "0.00",
    })
    expect(await byId(flagged.id)).toMatchObject({
      status: "flagged",
      unpaidAmount: "50.00",
    })
    expect(await byId(rejected.id)).toMatchObject({
      status: "rejected",
      unpaidAmount: "50.00",
    })
    expect(await byId(held.id)).toMatchObject({
      status: "pending",
      unpaidAmount: "50.00",
    })
    expect(await byId(refunded.id)).toMatchObject({
      status: "pending",
      unpaidAmount: "50.00",
    })
    expect(await byId(otherMonth.id)).toMatchObject({
      status: "pending",
      unpaidAmount: "50.00",
    })
  })
})
