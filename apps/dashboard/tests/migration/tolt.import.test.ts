import { describe, it, expect } from "vitest"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliate, payoutRecord } from "@/db/schema"
import { importNormalizedData } from "@/lib/server/migration/importNormalizedData"
import type {
  MigrationImportOptions,
  NormalizedMigrationData,
} from "@/lib/types/migration"
import { fakeRedis } from "../setup/fakeRedis"
import { createTestOrg, newId, uid } from "../helpers/factories"
import {
  clicksByLink,
  invoicesByTx,
  promoByExternalId,
  referralsByOrg,
} from "../helpers/queries"

const options: MigrationImportOptions = {
  applyCampaignSettings: true, // safely no-ops when campaigns is empty
  importVisitorsAsClicks: true,
  importCoupons: true,
  importReferrals: true,
  importCommissions: true,
  importPaidPayouts: true,
  updateExistingAffiliates: false,
}

function makeToltPayload(ids: {
  token: string
  partnerEmail: string
  buyerEmail: string
  promoExtId: string
  txId: string
  subId: string
  paidPayoutId: string
}): NormalizedMigrationData {
  return {
    provider: "tolt",
    campaigns: [],
    affiliates: [
      {
        externalId: "part_1",
        name: "Jordan Lee",
        email: ids.partnerEmail,
        status: "active",
        paypalEmail: null,
        wiseEmail: null,
        websiteUrl: "https://jordan.example.com",
        onboardingCompleted: true,
        campaignExternalId: "prg_1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        links: [],
      },
    ],
    links: [
      {
        externalId: "lnk_1",
        affiliateExternalId: "part_1",
        token: ids.token,
        url: null,
        visitors: 12,
        leads: 1,
        conversions: 1,
      },
    ],
    coupons: [
      {
        externalId: ids.promoExtId,
        stripeCouponId: null,
        code: `TOLT_${uid()}`.toUpperCase(),
        provider: "stripe",
        isActive: true,
        affiliateExternalId: "part_1",
        discountType: "PERCENTAGE",
        discountValue: "20.00",
        durationValue: 3,
        durationUnit: "month",
      },
    ],
    referrals: [
      {
        externalId: "cus_tolt_1",
        affiliateExternalId: "part_1",
        affiliateEmail: ids.partnerEmail,
        linkToken: ids.token,
        signupEmail: ids.buyerEmail,
        customerId: newId("cus"),
        state: "conversion",
        signedAt: new Date("2026-02-01T00:00:00.000Z"),
        convertedAt: new Date("2026-02-02T00:00:00.000Z"),
      },
    ],
    commissions: [
      {
        externalId: newId("comm"),
        saleExternalId: newId("txn"),
        transactionId: ids.txId,
        subscriptionId: ids.subId,
        paymentProvider: "stripe",
        customerId: newId("cus"),
        buyerEmail: ids.buyerEmail,
        affiliateExternalId: "part_1",
        affiliateEmail: ids.partnerEmail,
        linkToken: ids.token,
        referralExternalId: "cus_tolt_1",
        amount: "50.00",
        currency: "USD",
        rawAmount: "50.00",
        rawCurrency: "USD",
        commission: "10.00",
        status: "approved",
        reason: "subscription_create",
        holdUntil: null,
        paidAt: null,
        refundedAt: null,
        createdAt: new Date("2026-02-02T00:00:00.000Z"),
      },
    ],
    payouts: [
      {
        externalId: ids.paidPayoutId,
        affiliateExternalId: "part_1",
        affiliateEmail: ids.partnerEmail,
        amount: "10.00",
        currency: "USD",
        state: "paid",
        paidAt: null, // dashboard-marked paid -> importer falls back to createdAt
        createdAt: new Date("2026-03-01T00:00:00.000Z"),
      },
    ],
    warnings: [],
  }
}

describe("Tolt importNormalizedData (real Postgres + fakeRedis)", () => {
  it("imports Tolt partner, link, clicks, real coupon discount, subscription invoice, and paid payout idempotently", async () => {
    const { org } = await createTestOrg({ websiteUrl: "https://acme.test" })
    const ids = {
      token: `tolt_${uid()}`,
      partnerEmail: `jordan-${uid()}@test.example.com`,
      buyerEmail: `buyer-${uid()}@test.example.com`,
      promoExtId: newId("promo"),
      txId: newId("ch"),
      subId: newId("sub"),
      paidPayoutId: newId("pout"),
    }

    const payload = makeToltPayload(ids)
    const first = await importNormalizedData(org.id, payload, options)

    expect(first.appliedCampaignSettings).toBe(false)
    expect(first.stats).toMatchObject({
      affiliatesCreated: 1,
      linksCreated: 1,
      linksSyncedToRedis: 1,
      visitorClicksInserted: 1,
      couponsCreated: 1,
      referralsCreated: 1,
      commissionsCreated: 1,
      payoutsCreated: 1,
    })

    const [partner] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.email, ids.partnerEmail))
    expect(partner).toMatchObject({
      name: "Jordan Lee",
      websiteUrl: "https://jordan.example.com",
      onboardingCompleted: true,
    })

    // Synced to fakeRedis
    expect(await fakeRedis.get(`ref:${ids.token}`)).toBeTruthy()

    // Click row tagged with tolt_import
    const clicks = await clicksByLink(ids.token)
    expect(clicks).toHaveLength(1)
    expect(clicks[0]).toMatchObject({
      clickCount: 12,
      referrer: "tolt_import",
    })

    // Real coupon discount & repeating duration persisted
    const promo = await promoByExternalId(org.id, ids.promoExtId)
    expect(promo).toMatchObject({
      discountType: "PERCENTAGE",
      discountValue: "20.00",
      commissionDurationValue: 3,
      commissionDurationUnit: "month",
      affiliateId: partner.id,
    })

    // Invoice carries subscriptionId and billing reason
    const invs = await invoicesByTx(ids.txId, "stripe")
    expect(invs).toHaveLength(1)
    expect(invs[0]).toMatchObject({
      subscriptionId: ids.subId,
      reason: "subscription_create",
      status: "approved",
      commission: "10.00",
    })

    // Paid payout falls back to createdAt when paidAt is null
    const payouts = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.orgId, org.id))
    expect(payouts).toHaveLength(1)
    expect(payouts[0]).toMatchObject({
      externalRewardId: `tolt_payout_${ids.paidPayoutId}`,
      amount: "10.00",
      verificationStatus: "verified",
    })
    expect(payouts[0].paidAt?.toISOString()).toBe("2026-03-01T00:00:00.000Z")

    // Second run is fully idempotent
    const second = await importNormalizedData(org.id, payload, options)
    expect(second.stats).toMatchObject({
      affiliatesCreated: 0,
      affiliatesSkipped: 1,
      linksCreated: 0,
      linksReused: 1,
      visitorClicksInserted: 0,
      couponsCreated: 0,
      couponsSkipped: 1,
      referralsCreated: 0,
      commissionsCreated: 0,
      commissionsSkipped: 1,
      payoutsCreated: 0,
      payoutsSkipped: 1,
    })
    expect((await referralsByOrg(org.id))[0]).toMatchObject({
      totalRevenue: "50.00",
      commissionEarned: "10.00",
    })
  })
})
