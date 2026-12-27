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
  applyCampaignSettings: true,
  importVisitorsAsClicks: true,
  importCoupons: true,
  importReferrals: true,
  importCommissions: true,
  importPaidPayouts: true,
  updateExistingAffiliates: false,
}

function makeFirstPromoterPayload(ids: {
  token: string
  email: string
  buyerEmail: string
  promoExtId: string
  paidTxId: string
  flaggedTxId: string
  payoutId: string
}): NormalizedMigrationData {
  return {
    provider: "firstpromoter",
    campaigns: [],
    affiliates: [
      {
        externalId: "101",
        name: "Jane Doe",
        email: ids.email,
        status: "active",
        paypalEmail: null,
        wiseEmail: null,
        websiteUrl: "https://jane.example.com",
        onboardingCompleted: true,
        campaignExternalId: "10",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        links: [],
      },
    ],
    links: [
      {
        externalId: "501",
        affiliateExternalId: "101",
        token: ids.token,
        url: `https://acme.test/?fpr=${ids.token}`,
        visitors: 55,
        leads: 1,
        conversions: 1,
      },
    ],
    coupons: [
      {
        externalId: ids.promoExtId,
        stripeCouponId: null,
        code: `FP_${uid()}`.toUpperCase(),
        provider: "stripe",
        isActive: true,
        affiliateExternalId: "101",
      },
    ],
    referrals: [
      {
        externalId: "701",
        affiliateExternalId: "101",
        affiliateEmail: ids.email,
        linkToken: ids.token,
        signupEmail: ids.buyerEmail,
        customerId: newId("user"),
        state: "conversion",
        signedAt: new Date("2026-02-01T00:00:00.000Z"),
        convertedAt: new Date("2026-02-02T00:00:00.000Z"),
      },
    ],
    commissions: [
      {
        externalId: "801",
        saleExternalId: ids.paidTxId,
        transactionId: ids.paidTxId,
        paymentProvider: "stripe",
        customerId: newId("user"),
        buyerEmail: ids.buyerEmail,
        affiliateExternalId: "101",
        affiliateEmail: ids.email,
        linkToken: ids.token,
        referralExternalId: "701",
        amount: "100.00",
        currency: "USD",
        rawAmount: "100.00",
        rawCurrency: "USD",
        commission: "20.00",
        status: "paid",
        reason: "one_time",
        holdUntil: null,
        paidAt: new Date("2026-03-01T00:00:00.000Z"),
        refundedAt: null,
        createdAt: new Date("2026-02-02T00:00:00.000Z"),
      },
      {
        externalId: "802",
        saleExternalId: ids.flaggedTxId,
        transactionId: ids.flaggedTxId,
        paymentProvider: "stripe",
        customerId: newId("user"),
        buyerEmail: ids.buyerEmail,
        affiliateExternalId: "101",
        affiliateEmail: ids.email,
        linkToken: ids.token,
        referralExternalId: "701",
        amount: "50.00",
        currency: "USD",
        rawAmount: "50.00",
        rawCurrency: "USD",
        commission: "10.00",
        status: "flagged",
        reason: "one_time",
        holdUntil: null,
        paidAt: null,
        refundedAt: null,
        createdAt: new Date("2026-02-05T00:00:00.000Z"),
      },
    ],
    payouts: [
      {
        externalId: ids.payoutId,
        affiliateExternalId: "101",
        affiliateEmail: ids.email,
        amount: "20.00",
        currency: "USD",
        state: "paid",
        paidAt: new Date("2026-03-05T00:00:00.000Z"),
        createdAt: new Date("2026-03-04T00:00:00.000Z"),
      },
    ],
    warnings: [],
  }
}

describe("FirstPromoter importNormalizedData (real Postgres + fakeRedis)", () => {
  it("imports promoter, link, clicks, coupon, referral, paid/flagged invoices, and payout idempotently", async () => {
    const { org } = await createTestOrg({ websiteUrl: "https://acme.test" })
    const ids = {
      token: `fp_${uid()}`,
      email: `jane-${uid()}@test.example.com`,
      buyerEmail: `buyer-${uid()}@test.example.com`,
      promoExtId: newId("promo_stripe"),
      paidTxId: newId("evt_paid"),
      flaggedTxId: newId("evt_flag"),
      payoutId: newId("fp_pay"),
    }

    const payload = makeFirstPromoterPayload(ids)
    const first = await importNormalizedData(org.id, payload, options)

    expect(first.stats).toMatchObject({
      affiliatesCreated: 1,
      linksCreated: 1,
      linksSyncedToRedis: 1,
      visitorClicksInserted: 1,
      couponsCreated: 1,
      referralsCreated: 1,
      commissionsCreated: 2,
      payoutsCreated: 1,
    })

    const [promoter] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.email, ids.email))
    expect(promoter).toMatchObject({
      name: "Jane Doe",
      websiteUrl: "https://jane.example.com",
      onboardingCompleted: true,
    })

    expect(await fakeRedis.get(`ref:${ids.token}`)).toBeTruthy()
    expect((await clicksByLink(ids.token))[0]).toMatchObject({
      clickCount: 55,
      referrer: "firstpromoter_import",
    })
    expect(await promoByExternalId(org.id, ids.promoExtId)).toMatchObject({
      affiliateId: promoter.id,
      isActive: true,
    })

    expect((await invoicesByTx(ids.paidTxId, "stripe"))[0]).toMatchObject({
      status: "paid",
      paidAmount: "20.00",
      unpaidAmount: "0.00",
    })
    expect((await invoicesByTx(ids.flaggedTxId, "stripe"))[0]).toMatchObject({
      status: "flagged",
      paidAmount: "0.00",
      unpaidAmount: "10.00",
    })

    expect((await referralsByOrg(org.id))[0]).toMatchObject({
      totalRevenue: "150.00",
      commissionEarned: "30.00",
    })

    const payouts = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.orgId, org.id))
    expect(payouts).toHaveLength(1)
    expect(payouts[0]).toMatchObject({
      externalRewardId: `firstpromoter_payout_${ids.payoutId}`,
      amount: "20.00",
      verificationStatus: "verified",
    })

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
      commissionsSkipped: 2,
      payoutsCreated: 0,
      payoutsSkipped: 1,
    })
    expect((await referralsByOrg(org.id))[0]).toMatchObject({
      totalRevenue: "150.00",
      commissionEarned: "30.00",
    })
  })
})
