import { describe, it, expect, beforeEach } from "vitest"
import {
  createPolarScenario,
  createPromo,
  newId,
  type Scenario,
} from "../../helpers/factories"
import { buildOrder, orderPaid } from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import { invoicesByTx, promoById, referralsByOrg } from "../../helpers/queries"

const pay = (s: Scenario, order: Record<string, any>) =>
  sendPolarEvent(s.orgId, orderPaid(order), { secret: s.secret })

describe("polar order.paid → link attribution (checkout metadata)", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("one-time purchase: 50% of $100 → invoice, converted referral", async () => {
    const order = buildOrder({
      net_amount: 10000,
      metadata: s.affiliateMetadata(),
    })
    const res = await pay(s, order)

    expect(res.status).toBe(200)
    const [inv] = await invoicesByTx(order.id)
    expect(inv).toMatchObject({
      paymentProvider: "polar",
      subscriptionId: null,
      customerId: order.customer_id,
      amount: "100.00",
      currency: "USD",
      rawCurrency: "USD",
      commission: "50.00",
      paidAmount: "0.00",
      unpaidAmount: "50.00",
      affiliateLinkId: s.link.id,
      promotionCodeId: null,
      reason: "one_time",
      status: "pending",
    })

    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({
      affiliateId: s.affiliate.id,
      affiliateLinkId: s.link.id,
      signupEmail: "buyer@example.com",
      totalRevenue: "100.00",
      commissionEarned: "50.00",
    })
    expect(refs[0].convertedAt).not.toBeNull()
  })

  it("commission is calculated on the NET amount (after discount, before tax)", async () => {
    const order = buildOrder({
      subtotal_amount: 10000,
      discount_amount: 2000,
      net_amount: 8000,
      tax_amount: 1600,
      total_amount: 9600,
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)
    const [inv] = await invoicesByTx(order.id)
    expect(inv.amount).toBe("80.00")
    expect(inv.commission).toBe("40.00")
  })

  it.each(["fixed", "FLAT_FEE", "flat_fee"])(
    "flat-fee commission (cookie type %j) ignores the order size",
    async (type) => {
      const order = buildOrder({
        net_amount: 2500,
        metadata: s.affiliateMetadata({
          commissionType: type,
          commissionValue: 7.5,
        }),
      })
      await pay(s, order)
      const [inv] = await invoicesByTx(order.id)
      expect(inv.amount).toBe("25.00")
      expect(inv.commission).toBe("7.50")
    }
  )

  it.each(["percentage", "PERCENTAGE"])(
    "percentage commission (cookie type %j)",
    async (type) => {
      const order = buildOrder({
        net_amount: 10000,
        metadata: s.affiliateMetadata({
          commissionType: type,
          commissionValue: 20,
        }),
      })
      await pay(s, order)
      expect((await invoicesByTx(order.id))[0].commission).toBe("20.00")
    }
  )

  it("falls back to the organization's commission when the cookie has no commission info", async () => {
    const own = await createPolarScenario({
      org: { commissionType: "PERCENTAGE", commissionValue: "30.00" },
    })
    const order = buildOrder({
      net_amount: 10000,
      metadata: own.affiliateMetadata({
        commissionType: undefined,
        commissionValue: undefined,
      }),
    })
    await pay(own, order)
    expect((await invoicesByTx(order.id))[0].commission).toBe("30.00")
  })

  it("uses the subscription's metadata when the order's own metadata is empty", async () => {
    const order = buildOrder({
      net_amount: 10000,
      metadata: {},
      subscription_id: newId("sub"),
      subscription: { metadata: s.affiliateMetadata({ commissionValue: 20 }) },
    })
    await pay(s, order)
    const [inv] = await invoicesByTx(order.id)
    expect(inv.commission).toBe("20.00")
    expect(inv.affiliateLinkId).toBe(s.link.id)
  })

  it("lower-cases the referral email taken from the cookie", async () => {
    const order = buildOrder({
      metadata: s.affiliateMetadata({ email: "Mixed.Case@Example.COM" }),
    })
    await pay(s, order)
    expect((await referralsByOrg(s.orgId))[0].signupEmail).toBe(
      "mixed.case@example.com"
    )
  })

  it("falls back to the customer's email, then to <customerId>@polar.sh", async () => {
    const withCustomerEmail = buildOrder({
      metadata: s.affiliateMetadata({ email: undefined }),
    })
    withCustomerEmail.customer.email = "Customer.Email@Example.com"
    await pay(s, withCustomerEmail)

    const noEmailAtAll = buildOrder({
      metadata: s.affiliateMetadata({ email: undefined }),
    })
    noEmailAtAll.customer = { id: noEmailAtAll.customer_id } as any
    await pay(s, noEmailAtAll)

    const emails = (await referralsByOrg(s.orgId))
      .map((r) => r.signupEmail)
      .sort()
    expect(emails).toEqual(
      [
        "customer.email@example.com",
        `${noEmailAtAll.customer_id}@polar.sh`,
      ].sort()
    )
  })
})

describe("polar order.paid → orders that must NOT create a commission", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("no attribution at all (organic customer)", async () => {
    const order = buildOrder()
    const res = await pay(s, order)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })

  it("free order (net 0), e.g. 100% discount", async () => {
    const order = buildOrder({
      net_amount: 0,
      discount_amount: 10000,
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })

  it("order without a customer id", async () => {
    const order = buildOrder({
      customer_id: undefined,
      customer: undefined,
      metadata: s.affiliateMetadata(),
    })
    const res = await pay(s, order)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("order without an id is ignored (200, nothing written)", async () => {
    const res = await pay(
      s,
      buildOrder({ id: undefined, metadata: s.affiliateMetadata() })
    )
    expect(res.status).toBe(200)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })

  it("cookie metadata is not valid JSON", async () => {
    const order = buildOrder({
      metadata: { refearnapp_affiliate_code: "{not json" },
    })
    const res = await pay(s, order)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("cookie points to an affiliate link that does not exist", async () => {
    const order = buildOrder({
      metadata: s.affiliateMetadata({ code: "doesNotExist" }),
    })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("cookie points to ANOTHER organization's link (cross-org protection)", async () => {
    const other = await createPolarScenario()
    const order = buildOrder({ metadata: other.affiliateMetadata() }) // other org's link code
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
    expect(await referralsByOrg(other.orgId)).toHaveLength(0)
  })

  it("unknown currency (no exchange rate) fails loudly so Polar retries, and writes nothing", async () => {
    const order = buildOrder({
      currency: "xyz",
      metadata: s.affiliateMetadata(),
    })
    const res = await pay(s, order)
    expect(res.status).toBeGreaterThanOrEqual(500)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })
})

describe("polar order.paid → currencies", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  // test rates (per 1 USD): EUR 0.8, GBP 0.5, CAD 1.25, JPY 150
  it.each([
    { currency: "eur", net: 8000, raw: "EUR" }, // 80.00 EUR / 0.8 = $100
    { currency: "gbp", net: 5000, raw: "GBP" }, // 50.00 GBP / 0.5 = $100
    { currency: "cad", net: 12500, raw: "CAD" }, // 125.00 CAD / 1.25 = $100
    { currency: "jpy", net: 15000, raw: "JPY" }, // 15000 JPY (0 decimals) / 150 = $100
  ])(
    "$currency order is converted to USD ($raw)",
    async ({ currency, net, raw }) => {
      const order = buildOrder({
        currency,
        net_amount: net,
        metadata: s.affiliateMetadata(),
      })
      await pay(s, order)
      const [inv] = await invoicesByTx(order.id)
      expect(inv).toMatchObject({
        amount: "100.00",
        currency: "USD",
        rawCurrency: raw,
        commission: "50.00",
      })
    }
  )
})

describe("polar order.paid → promo code (discount) attribution", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("uses the promo's own commission (20%) and updates promo stats", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: "disc_promo1",
      affiliateId: s.affiliate.id,
      commissionType: "PERCENTAGE",
      commissionValue: "20.00",
    })
    const order = buildOrder({ net_amount: 10000, discount_id: "disc_promo1" })
    await pay(s, order)

    const [inv] = await invoicesByTx(order.id)
    expect(inv).toMatchObject({
      commission: "20.00",
      promotionCodeId: promo.id,
      affiliateLinkId: null,
    })

    const stats = await promoById(promo.id)
    expect(stats).toMatchObject({
      totalSales: 1,
      totalRevenueGenerated: "100.00",
    })

    const [ref] = await referralsByOrg(s.orgId)
    expect(ref).toMatchObject({
      affiliateId: s.affiliate.id,
      promotionCodeId: promo.id,
      affiliateLinkId: null,
    })
  })

  it("flat-fee promo pays the fixed amount", async () => {
    await createPromo(s.orgId, {
      externalId: "disc_flat",
      affiliateId: s.affiliate.id,
      commissionType: "FLAT_FEE",
      commissionValue: "12.00",
    })
    const order = buildOrder({ net_amount: 10000, discount_id: "disc_flat" })
    await pay(s, order)
    expect((await invoicesByTx(order.id))[0].commission).toBe("12.00")
  })

  it("promo wins over the cookie when both are present", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: "disc_wins",
      affiliateId: s.affiliate.id,
      commissionValue: "20.00",
    })
    const order = buildOrder({
      discount_id: "disc_wins",
      metadata: s.affiliateMetadata({ commissionValue: 50 }),
    })
    await pay(s, order)
    const [inv] = await invoicesByTx(order.id)
    expect(inv.commission).toBe("20.00")
    expect(inv.promotionCodeId).toBe(promo.id)
    expect(inv.affiliateLinkId).toBeNull()
  })

  it("promo without an affiliate falls back to the cookie (and is not credited)", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: "disc_noaff",
      affiliateId: null,
    })
    const order = buildOrder({
      discount_id: "disc_noaff",
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)
    const [inv] = await invoicesByTx(order.id)
    expect(inv).toMatchObject({
      affiliateLinkId: s.link.id,
      promotionCodeId: null,
      commission: "50.00",
    })
    expect(await promoById(promo.id)).toMatchObject({ totalSales: 0 })
  })

  it("promo without an affiliate and no cookie → no commission", async () => {
    await createPromo(s.orgId, { externalId: "disc_orphan", affiliateId: null })
    const order = buildOrder({ discount_id: "disc_orphan" })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("a promo that belongs to ANOTHER organization is ignored", async () => {
    const other = await createPolarScenario()
    await createPromo(other.orgId, {
      externalId: "disc_shared",
      affiliateId: other.affiliate.id,
    })
    const order = buildOrder({ discount_id: "disc_shared" })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
    expect(await referralsByOrg(other.orgId)).toHaveLength(0)
  })

  it("two orders with the same promo accumulate the stats", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: "disc_twice",
      affiliateId: s.affiliate.id,
    })
    await pay(s, buildOrder({ net_amount: 10000, discount_id: "disc_twice" }))
    await pay(s, buildOrder({ net_amount: 5000, discount_id: "disc_twice" }))
    expect(await promoById(promo.id)).toMatchObject({
      totalSales: 2,
      totalRevenueGenerated: "150.00",
    })
  })
})

describe("polar order.paid → simultaneous deliveries", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("two simultaneous deliveries of the same order → one invoice", async () => {
    const order = buildOrder({ metadata: s.affiliateMetadata() })
    await Promise.all([pay(s, order), pay(s, order)])
    expect(await invoicesByTx(order.id)).toHaveLength(1)
  })
})
