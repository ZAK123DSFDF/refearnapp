import { describe, it, expect } from "vitest"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliateLink,
  affiliatePayoutMethod,
  organization,
  payoutRecord,
  subscription,
} from "@/db/schema"
import { importNormalizedData } from "@/lib/server/migration/importNormalizedData"
import type {
  MigrationImportOptions,
  NormalizedMigrationData,
} from "@/lib/types/migration"
import { fakeRedis } from "../setup/fakeRedis"
import {
  createAffiliate,
  createLink,
  createTestOrg,
  newId,
  uid,
} from "../helpers/factories"
import {
  clicksByLink,
  invoicesByTx,
  promoByExternalId,
  referralsByOrg,
} from "../helpers/queries"

const defaultOptions: MigrationImportOptions = {
  campaignExternalId: "camp_1",
  applyCampaignSettings: true,
  importVisitorsAsClicks: true,
  importCoupons: true,
  importReferrals: true,
  importCommissions: true,
  importPaidPayouts: true,
  updateExistingAffiliates: false,
}

function makeMigrationPayload(opts: {
  aliceToken: string
  takenToken: string
  aliceEmail: string
  bobEmail: string
  buyerEmail: string
  couponExternalId: string
  txId: string
  paidPayoutId: string
  pendingPayoutId: string
}): NormalizedMigrationData {
  return {
    provider: "rewardful",
    campaigns: [
      {
        externalId: "camp_1",
        name: "Main Campaign",
        url: "https://acme.test",
        isDefault: true,
        programType: "open",
        commissionType: "PERCENTAGE",
        commissionValue: "30.00",
        commissionDurationValue: 12,
        commissionDurationUnit: "month",
        cookieLifetimeValue: 60,
        cookieLifetimeUnit: "day",
        minimumPayoutThreshold: "50.00",
        holdPeriodDays: 30,
        currency: "USD",
        stripeCouponId: "str_cpn_test",
        visitors: 100,
        leads: 5,
        conversions: 2,
        affiliatesCount: 2,
      },
    ],
    affiliates: [
      {
        externalId: "rf_aff_1",
        name: "Alice Smith",
        email: opts.aliceEmail,
        status: "active",
        paypalEmail: "alice-paypal@test.example.com",
        wiseEmail: "alice-wise@test.example.com",
        campaignExternalId: "camp_1",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        links: [],
      },
      {
        externalId: "rf_aff_2",
        name: "Bob Jones",
        email: opts.bobEmail,
        status: "active",
        paypalEmail: null,
        wiseEmail: null,
        campaignExternalId: "camp_1",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        links: [],
      },
    ],
    links: [
      {
        externalId: "rf_link_1",
        affiliateExternalId: "rf_aff_1",
        token: opts.aliceToken,
        url: `https://acme.test/?via=${opts.aliceToken}`,
        visitors: 25,
        leads: 1,
        conversions: 1,
      },
      {
        externalId: "rf_link_2",
        affiliateExternalId: "rf_aff_2",
        token: opts.takenToken,
        url: `https://acme.test/?via=${opts.takenToken}`,
        visitors: 10,
        leads: 0,
        conversions: 0,
      },
    ],
    coupons: [
      {
        externalId: opts.couponExternalId,
        stripeCouponId: "str_cpn_test",
        code: `ALICE_${uid()}`.toUpperCase(),
        provider: "stripe",
        isActive: true,
        affiliateExternalId: "rf_aff_1",
      },
    ],
    referrals: [
      {
        externalId: "rf_ref_1",
        affiliateExternalId: "rf_aff_1",
        affiliateEmail: opts.aliceEmail,
        linkToken: opts.aliceToken,
        signupEmail: opts.buyerEmail,
        customerId: newId("cus"),
        state: "lead",
        signedAt: new Date("2026-02-01T00:00:00.000Z"),
        convertedAt: null,
      },
    ],
    commissions: [
      {
        externalId: newId("rf_comm"),
        saleExternalId: newId("rf_sale"),
        transactionId: opts.txId,
        paymentProvider: "stripe",
        customerId: newId("cus"),
        buyerEmail: opts.buyerEmail,
        affiliateExternalId: "rf_aff_1",
        affiliateEmail: opts.aliceEmail,
        linkToken: opts.aliceToken,
        referralExternalId: "rf_ref_1",
        amount: "100.00",
        currency: "USD",
        rawAmount: "100.00",
        rawCurrency: "USD",
        commission: "30.00",
        status: "approved",
        reason: "one_time",
        holdUntil: new Date("2026-03-01T00:00:00.000Z"),
        paidAt: null,
        refundedAt: null,
        createdAt: new Date("2026-02-02T00:00:00.000Z"),
      },
    ],
    payouts: [
      {
        externalId: opts.paidPayoutId,
        affiliateExternalId: "rf_aff_1",
        affiliateEmail: opts.aliceEmail,
        amount: "30.00",
        currency: "USD",
        state: "paid",
        paidAt: new Date("2026-03-05T00:00:00.000Z"),
        createdAt: new Date("2026-03-04T00:00:00.000Z"),
      },
      {
        externalId: opts.pendingPayoutId,
        affiliateExternalId: "rf_aff_1",
        affiliateEmail: opts.aliceEmail,
        amount: "15.00",
        currency: "USD",
        state: "pending",
        paidAt: null,
        createdAt: new Date("2026-03-06T00:00:00.000Z"),
      },
    ],
    warnings: [],
  }
}

describe("importNormalizedData (real Postgres + fakeRedis)", () => {
  it("imports records, handles global link collision, writes createFullUrl-shaped Redis metadata, and skips unpaid payouts", async () => {
    // Another org owns the colliding link token
    const { org: otherOrg } = await createTestOrg()
    const otherAff = await createAffiliate(otherOrg.id)
    const takenLink = await createLink(otherOrg.id, otherAff.id)

    const { org, owner } = await createTestOrg({
      websiteUrl: "https://acme.test",
      supportEmail: "support@acme.test",
    })
    const subExpires = new Date("2027-01-15T00:00:00.000Z")
    await db.insert(subscription).values({
      userId: owner.id,
      plan: "PRO",
      expiresAt: subExpires,
    })

    const ids = {
      aliceToken: `alice_${uid()}`,
      takenToken: takenLink.id,
      aliceEmail: `alice-${uid()}@test.example.com`,
      bobEmail: `bob-${uid()}@test.example.com`,
      buyerEmail: `buyer-${uid()}@test.example.com`,
      couponExternalId: newId("promo"),
      txId: newId("ch"),
      paidPayoutId: newId("pay_paid"),
      pendingPayoutId: newId("pay_pend"),
    }

    const res = await importNormalizedData(
      org.id,
      makeMigrationPayload(ids),
      defaultOptions
    )

    // Org settings updated from selected campaign
    expect(res.appliedCampaignSettings).toBe(true)
    const [updatedOrg] = await db
      .select()
      .from(organization)
      .where(eq(organization.id, org.id))
    expect(updatedOrg).toMatchObject({
      commissionValue: "30.00",
      cookieLifetimeValue: 60,
      minimumPayoutThreshold: "50.00",
      holdPeriodDays: 30,
      referralParam: "via",
    })

    expect(res.stats).toMatchObject({
      affiliatesCreated: 2,
      affiliatesSkipped: 0,
      payoutMethodsUpserted: 1,
      linksCreated: 2,
      linksRenamedOnCollision: 1,
      linksSyncedToRedis: 2,
      visitorClicksInserted: 2,
      couponsCreated: 1,
      referralsCreated: 1,
      commissionsCreated: 1,
      payoutsCreated: 1,
    })

    // Wise email warned and NOT inserted into affiliate_payout_method
    expect(res.warnings.some((w) => w.message.includes("Wise"))).toBe(true)
    expect(res.warnings.some((w) => w.message.includes(ids.takenToken))).toBe(
      true
    )

    const [alice] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.email, ids.aliceEmail))
    const aliceMethods = await db
      .select()
      .from(affiliatePayoutMethod)
      .where(eq(affiliatePayoutMethod.affiliateId, alice.id))
    expect(aliceMethods).toHaveLength(1)
    expect(aliceMethods[0]).toMatchObject({
      provider: "paypal",
      accountIdentifier: "alice-paypal@test.example.com",
      isDefault: true,
    })

    // Alice's token preserved; Bob's colliding token got a new id
    const orgLinks = await db
      .select()
      .from(affiliateLink)
      .where(eq(affiliateLink.organizationId, org.id))
    expect(orgLinks.map((l) => l.id)).toContain(ids.aliceToken)
    expect(orgLinks.map((l) => l.id)).not.toContain(ids.takenToken)

    // Redis payload matches createFullUrl shape exactly
    const rawRedis = await fakeRedis.get(`ref:${ids.aliceToken}`)
    expect(rawRedis).toBeTruthy()
    expect(JSON.parse(rawRedis!)).toMatchObject({
      orgId: org.id,
      ownerId: owner.id,
      planType: "PRO",
      paymentType: "SUBSCRIPTION",
      expiresAt: subExpires.toISOString(),
      websiteUrl: "acme.test",
      referralParam: "via",
      supportEmail: "support@acme.test",
      cookieLifetimeValue: "60",
      commissionValue: "30.00",
    })

    // Visitor click, coupon, invoice, referral totals, and paid-only payout
    expect(await clicksByLink(ids.aliceToken)).toHaveLength(1)
    expect((await clicksByLink(ids.aliceToken))[0]).toMatchObject({
      clickCount: 25,
      referrer: "rewardful_import",
    })

    expect(await promoByExternalId(org.id, ids.couponExternalId)).toMatchObject(
      {
        provider: "stripe",
        affiliateId: alice.id,
        isActive: true,
      }
    )

    const invs = await invoicesByTx(ids.txId, "stripe")
    expect(invs).toHaveLength(1)
    expect(invs[0]).toMatchObject({
      amount: "100.00",
      commission: "30.00",
      paidAmount: "0.00",
      unpaidAmount: "30.00",
      status: "approved",
      affiliateLinkId: ids.aliceToken,
    })

    const refs = await referralsByOrg(org.id)
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({
      signupEmail: ids.buyerEmail,
      totalRevenue: "100.00",
      commissionEarned: "30.00",
    })
    expect(refs[0].convertedAt).toBeTruthy()

    const payouts = await db
      .select()
      .from(payoutRecord)
      .where(eq(payoutRecord.orgId, org.id))
    expect(payouts).toHaveLength(1)
    expect(payouts[0]).toMatchObject({
      externalRewardId: `rewardful_payout_${ids.paidPayoutId}`,
      amount: "30.00",
      verificationStatus: "verified",
      provider: "paypal",
    })
  })

  it("is idempotent on re-run and does not duplicate rows or double-count referral revenue", async () => {
    const { org } = await createTestOrg()
    const payload = makeMigrationPayload({
      aliceToken: `idem_${uid()}`,
      takenToken: `bob_${uid()}`,
      aliceEmail: `idem-a-${uid()}@test.example.com`,
      bobEmail: `idem-b-${uid()}@test.example.com`,
      buyerEmail: `idem-buyer-${uid()}@test.example.com`,
      couponExternalId: newId("promo"),
      txId: newId("ch"),
      paidPayoutId: newId("pay_paid"),
      pendingPayoutId: newId("pay_pend"),
    })

    await importNormalizedData(org.id, payload, defaultOptions)
    const second = await importNormalizedData(org.id, payload, defaultOptions)

    expect(second.stats).toMatchObject({
      affiliatesCreated: 0,
      affiliatesSkipped: 2,
      linksCreated: 0,
      linksReused: 2,
      visitorClicksInserted: 0,
      couponsCreated: 0,
      couponsSkipped: 1,
      referralsCreated: 0,
      commissionsCreated: 0,
      commissionsSkipped: 1,
      payoutsCreated: 0,
      payoutsSkipped: 1,
    })

    expect(
      await db
        .select()
        .from(affiliate)
        .where(eq(affiliate.organizationId, org.id))
    ).toHaveLength(2)
    expect(await referralsByOrg(org.id)).toHaveLength(1)
    expect((await referralsByOrg(org.id))[0]).toMatchObject({
      totalRevenue: "100.00",
      commissionEarned: "30.00",
    })
    expect(
      await db.select().from(payoutRecord).where(eq(payoutRecord.orgId, org.id))
    ).toHaveLength(1)
  })

  it("updates existing affiliate status and PayPal email only when updateExistingAffiliates is true", async () => {
    const { org } = await createTestOrg()
    const existing = await createAffiliate(org.id)
    await db.insert(affiliatePayoutMethod).values({
      affiliateId: existing.id,
      provider: "paypal",
      accountIdentifier: "old@paypal.test",
      isDefault: true,
    })

    const data: NormalizedMigrationData = {
      provider: "rewardful",
      campaigns: [],
      affiliates: [
        {
          externalId: "rf_existing",
          name: "Updated Name",
          email: existing.email,
          status: "suspended",
          paypalEmail: "new@paypal.test",
          wiseEmail: null,
          campaignExternalId: null,
          createdAt: new Date(),
          links: [],
        },
      ],
      links: [],
      coupons: [],
      referrals: [],
      commissions: [],
      payouts: [],
      warnings: [],
    }

    // With flag OFF: untouched
    await importNormalizedData(org.id, data, {
      ...defaultOptions,
      applyCampaignSettings: false,
      updateExistingAffiliates: false,
    })
    const [unchangedAff] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.id, existing.id))
    expect(unchangedAff.status).toBe("active")

    // With flag ON: updated
    await importNormalizedData(org.id, data, {
      ...defaultOptions,
      applyCampaignSettings: false,
      updateExistingAffiliates: true,
    })
    const [updatedAff] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.id, existing.id))
    expect(updatedAff).toMatchObject({
      name: "Updated Name",
      status: "suspended",
    })

    const [updatedMethod] = await db
      .select()
      .from(affiliatePayoutMethod)
      .where(eq(affiliatePayoutMethod.affiliateId, existing.id))
    expect(updatedMethod.accountIdentifier).toBe("new@paypal.test")
  })
})
