import { describe, it, expect } from "vitest"
import { addDays } from "date-fns"
import { db } from "@/db/drizzle"
import { affiliateInvoice } from "@/db/schema"
import { getAffiliateFraudAnalysis } from "@/lib/server/affiliate/getAffiliateFraudAnalysis"
import { updateInvoiceStatusService } from "@/services/updateInvoiceStatusService"
import { getAffiliatesWithStatsAction } from "@/lib/server/affiliate/getAffiliatesWithStats"
import {
  createAffiliate,
  createLink,
  createPromo,
  createTestOrg,
  newId,
} from "../helpers/factories"

describe("fraud analysis, invoice moderation & stats", () => {
  it("builds full summary, check breakdown, and includes promo-attributed invoices", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)
    const promo = await createPromo(org.id, {
      externalId: newId("promo"),
      affiliateId: aff.id,
      provider: "paddle",
    })

    await db.insert(affiliateInvoice).values([
      {
        paymentProvider: "stripe",
        customerId: "cus_clean",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: link.id,
        reason: "one_time",
        status: "pending",
        suspicionScore: 0,
        suspicionReasons: [],
        holdUntil: addDays(new Date(), 10), // held
      },
      {
        paymentProvider: "paddle",
        customerId: "cus_flagged",
        amount: "200.00",
        currency: "USD",
        commission: "100.00",
        paidAmount: "0.00",
        unpaidAmount: "100.00",
        promotionCodeId: promo.id,
        reason: "one_time",
        status: "flagged",
        suspicionScore: 100,
        suspicionReasons: ["self_referral_email", "ip_match"],
        holdUntil: addDays(new Date(), -5),
      },
    ])

    const analysis = await getAffiliateFraudAnalysis(org.id, aff.id)

    expect(analysis.affiliate.id).toBe(aff.id)
    expect(analysis.summary).toMatchObject({
      overallScore: 100,
      avgScore: 50,
      totalInvoices: 2,
      flaggedCount: 1,
      pendingCount: 1,
      heldCount: 1,
    })

    const emailCheck = analysis.checks.find(
      (c) => c.key === "self_referral_email"
    )!
    const ipCheck = analysis.checks.find((c) => c.key === "ip_match")!
    const velCheck = analysis.checks.find((c) => c.key === "high_velocity")!
    expect(emailCheck).toMatchObject({ triggeredCount: 1, percentage: 50 })
    expect(ipCheck).toMatchObject({ triggeredCount: 1, percentage: 50 })
    expect(velCheck).toMatchObject({ triggeredCount: 0, percentage: 0 })
    expect(analysis.invoices).toHaveLength(2)
  })

  it("enforces organization isolation on analysis and invoice status updates", async () => {
    const { org: orgA } = await createTestOrg()
    const { org: orgB } = await createTestOrg()
    const affA = await createAffiliate(orgA.id)
    const linkA = await createLink(orgA.id, affA.id)

    const [invA] = await db
      .insert(affiliateInvoice)
      .values({
        paymentProvider: "stripe",
        customerId: "cus_iso",
        amount: "100.00",
        currency: "USD",
        commission: "50.00",
        paidAmount: "0.00",
        unpaidAmount: "50.00",
        affiliateLinkId: linkA.id,
        reason: "one_time",
        status: "flagged",
        suspicionScore: 80,
      })
      .returning()

    await expect(
      getAffiliateFraudAnalysis(orgB.id, affA.id)
    ).rejects.toMatchObject({ status: 404, error: "AFFILIATE_NOT_FOUND" })

    await expect(
      updateInvoiceStatusService({
        orgId: orgB.id,
        invoiceId: invA.id,
        status: "approved",
      })
    ).rejects.toMatchObject({ status: 404, error: "INVOICE_NOT_FOUND" })
  })

  it("excludes flagged affiliates when excludeFlagged=true and restores them once approved", async () => {
    const { org } = await createTestOrg()
    const safeAff = await createAffiliate(org.id)
    const medAff = await createAffiliate(org.id)
    const flaggedAff = await createAffiliate(org.id)
    const safeLink = await createLink(org.id, safeAff.id)
    const medLink = await createLink(org.id, medAff.id)
    const flaggedLink = await createLink(org.id, flaggedAff.id)

    const past = addDays(new Date(), -10)
    const future = addDays(new Date(), 15)

    const [, , flaggedInv] = await db
      .insert(affiliateInvoice)
      .values([
        {
          paymentProvider: "stripe",
          customerId: "cus_safe",
          amount: "100.00",
          currency: "USD",
          commission: "50.00",
          paidAmount: "0.00",
          unpaidAmount: "50.00",
          affiliateLinkId: safeLink.id,
          reason: "one_time",
          status: "pending",
          suspicionScore: 0,
          holdUntil: past,
        },
        {
          paymentProvider: "stripe",
          customerId: "cus_med",
          amount: "100.00",
          currency: "USD",
          commission: "40.00",
          paidAmount: "0.00",
          unpaidAmount: "40.00",
          affiliateLinkId: medLink.id,
          reason: "one_time",
          status: "pending",
          suspicionScore: 40,
          holdUntil: future,
        },
        {
          paymentProvider: "stripe",
          customerId: "cus_flag",
          amount: "200.00",
          currency: "USD",
          commission: "100.00",
          paidAmount: "0.00",
          unpaidAmount: "100.00",
          affiliateLinkId: flaggedLink.id,
          reason: "one_time",
          status: "flagged",
          suspicionScore: 80,
          holdUntil: past,
        },
      ])
      .returning()

    const topRows = (await getAffiliatesWithStatsAction(
      org.id,
      undefined,
      undefined,
      undefined,
      { excludeFlagged: true, orderBy: "suspicionScore", orderDir: "desc" }
    )) as any[]

    expect(topRows.map((r) => r.id)).toEqual([medAff.id, safeAff.id])
    expect(topRows[0]).toMatchObject({
      heldUnpaid: 40,
      eligibleUnpaid: 0,
      flaggedUnpaid: 0,
    })

    // Approve the flagged invoice → affiliate returns to Top Affiliates & becomes eligible
    await updateInvoiceStatusService({
      orgId: org.id,
      invoiceId: flaggedInv.id,
      status: "approved",
    })

    const afterApprove = (await getAffiliatesWithStatsAction(
      org.id,
      undefined,
      undefined,
      undefined,
      { excludeFlagged: true, orderBy: "suspicionScore", orderDir: "desc" }
    )) as any[]

    expect(afterApprove.map((r) => r.id)).toEqual([
      flaggedAff.id,
      medAff.id,
      safeAff.id,
    ])
    expect(afterApprove[0]).toMatchObject({
      eligibleUnpaid: 100,
      flaggedCount: 0,
    })
  })
})
