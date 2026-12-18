import { describe, it, expect, beforeEach, vi } from "vitest"
import { addDays } from "date-fns"
import { sendEmail } from "@/lib/sendEmail"
import {
  createAffiliate,
  createPaddleScenario,
  createPromo,
  newId,
  type PaddleScenario,
} from "../../helpers/factories"
import {
  buildTransaction,
  paddleEvent,
} from "../../helpers/paddle/paddleEvents"
import { sendPaddleEvent } from "../../helpers/paddle/sendPaddle"
import {
  expectCloseTo,
  expirationBySub,
  invoicesBySub,
  invoicesByTx,
  promoById,
  referralsByOrg,
} from "../../helpers/queries"

const pay = (s: PaddleScenario, tx: Record<string, any>) =>
  sendPaddleEvent(s.orgId, paddleEvent("transaction.completed", tx), {
    secret: s.secret,
  })
// one sale = 2 emails (organization owner + affiliate)
const emails = () => vi.mocked(sendEmail).mock.calls.map(([m]) => m)

describe("paddle transaction.completed → cookie attribution", () => {
  let s: PaddleScenario
  beforeEach(async () => {
    s = await createPaddleScenario()
  })

  it("one-time purchase: 50% of $100 → invoice, converted referral, 2 emails", async () => {
    const tx = buildTransaction({ net: 10000, customData: s.customData() })
    const res = await pay(s, tx)

    expect(res.status).toBe(200)
    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      paymentProvider: "paddle",
      subscriptionId: null,
      customerId: tx.customer_id,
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
      signupEmail: "buyer@example.com",
      totalRevenue: "100.00",
      commissionEarned: "50.00",
    })
    expect(refs[0].convertedAt).not.toBeNull()
    expect(emails()).toHaveLength(2)
  })

  it("tax is NOT part of the commission base ($599 net + $53.15 tax)", async () => {
    // numbers from Paddle's own transaction.completed example
    const tx = buildTransaction({
      net: 59900,
      tax: 5315,
      customData: s.customData(),
    })
    await pay(s, tx)
    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      amount: "599.00",
      rawAmount: "59900.00",
      commission: "299.50",
    })
  })

  it("converts other currencies: 80 EUR = $100", async () => {
    const tx = buildTransaction({
      currency: "EUR",
      net: 8000,
      customData: s.customData(),
    })
    await pay(s, tx)
    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      amount: "100.00",
      rawCurrency: "EUR",
      rawAmount: "8000.00",
      commission: "50.00",
    })
  })

  it("zero-decimal currency: 15000 JPY = $100", async () => {
    const tx = buildTransaction({
      currency: "JPY",
      net: 15000,
      customData: s.customData(),
    })
    await pay(s, tx)
    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({ amount: "100.00", commission: "50.00" })
  })

  it("flat-fee cookie pays the flat amount", async () => {
    const tx = buildTransaction({
      net: 10000,
      customData: s.customData({
        commissionType: "FLAT_FEE",
        commissionValue: 10,
      }),
    })
    await pay(s, tx)
    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({ commission: "10.00" })
  })

  it("a free (zero total) one-time transaction records nothing, even for flat fees", async () => {
    const tx = buildTransaction({
      net: 0,
      customData: s.customData({
        commissionType: "FLAT_FEE",
        commissionValue: 10,
      }),
    })
    const res = await pay(s, tx)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
    expect(emails()).toHaveLength(0)
  })

  it("payment-method-change transactions are never a sale", async () => {
    const tx = buildTransaction({
      net: 10000,
      origin: "subscription_payment_method_change",
      subscriptionId: newId("sub"),
      customData: s.customData(),
    })
    await pay(s, tx)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("no custom_data and no promo → no invoice, still 200", async () => {
    const tx = buildTransaction({ net: 10000 })
    const res = await pay(s, tx)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("malformed cookie JSON is ignored (200, not a 500 retry loop)", async () => {
    const tx = buildTransaction({
      net: 10000,
      customData: { refearnapp_affiliate_code: "{not json" },
    })
    const res = await pay(s, tx)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("an affiliate link of ANOTHER organization is rejected", async () => {
    const other = await createPaddleScenario()
    const tx = buildTransaction({
      net: 10000,
      customData: s.customData({ code: other.link.id }),
    })
    await pay(s, tx)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })
})

describe("paddle transaction.completed → promo code attribution", () => {
  let s: PaddleScenario
  beforeEach(async () => {
    s = await createPaddleScenario()
  })

  it("discount_id → promo commission (20%), stats counted, no link on the invoice", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: newId("dsc"),
      affiliateId: s.affiliate.id,
      provider: "paddle",
      commissionValue: "20.00",
    })
    const tx = buildTransaction({ net: 10000, discountId: promo.externalId })
    await pay(s, tx)

    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      promotionCodeId: promo.id,
      affiliateLinkId: null,
      commission: "20.00",
    })
    expect(await promoById(promo.id)).toMatchObject({
      totalSales: 1,
      totalRevenueGenerated: "100.00",
    })
    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(1)
    expect(refs[0].signupEmail).toBe(`${tx.customer_id}@paddle.com`)
  })

  it("a promo of ANOTHER organization with the same discount id is ignored", async () => {
    const other = await createPaddleScenario()
    const discountId = newId("dsc")
    await createPromo(other.orgId, {
      externalId: discountId,
      affiliateId: other.affiliate.id,
      provider: "paddle",
    })
    const tx = buildTransaction({ net: 10000, discountId })
    await pay(s, tx)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("a promo without an affiliate falls back to the cookie", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: newId("dsc"),
      affiliateId: null,
      provider: "paddle",
    })
    const tx = buildTransaction({
      net: 10000,
      discountId: promo.externalId,
      customData: s.customData(),
    })
    await pay(s, tx)
    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      affiliateLinkId: s.link.id,
      commission: "50.00",
    })
  })

  it("promo WITH an affiliate wins over the cookie: the link affiliate is not paid", async () => {
    const promoAffiliate = await createAffiliate(s.orgId)
    const promo = await createPromo(s.orgId, {
      externalId: newId("dsc"),
      affiliateId: promoAffiliate.id,
      provider: "paddle",
      commissionValue: "20.00",
    })
    const tx = buildTransaction({
      net: 10000,
      discountId: promo.externalId,
      customData: s.customData(), // cookie of the OTHER affiliate (50%)
    })
    await pay(s, tx)

    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      promotionCodeId: promo.id,
      affiliateLinkId: null, // the cookie's link is ignored
      commission: "20.00", // promo rate, not the cookie's 50%
    })
    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(1)
    expect(refs[0].affiliateId).toBe(promoAffiliate.id)
  })
})

describe("paddle subscriptions: window, renewals, credits", () => {
  let s: PaddleScenario
  beforeEach(async () => {
    s = await createPaddleScenario()
  })

  it("first payment: subscription_create, window = billed date + 30 days", async () => {
    const sub = newId("sub")
    const tx = buildTransaction({
      net: 10000,
      subscriptionId: sub,
      customData: s.customData(),
    })
    await pay(s, tx)

    const [inv] = await invoicesBySub(sub, "paddle")
    expect(inv).toMatchObject({
      reason: "subscription_create",
      commission: "50.00",
    })
    const exp = await expirationBySub(sub)
    expect(exp).not.toBeNull()
    expectCloseTo(exp!.expirationDate, addDays(new Date(), 30))
  })

  it("renewal inside the window: subscription_update, no second referral, window unchanged", async () => {
    const sub = newId("sub")
    const customer = newId("ctm")
    await pay(
      s,
      buildTransaction({
        net: 10000,
        customerId: customer,
        subscriptionId: sub,
        customData: s.customData(),
      })
    )
    const windowBefore = (await expirationBySub(sub))!.expirationDate

    const renewal = buildTransaction({
      net: 10000,
      customerId: customer,
      subscriptionId: sub,
      origin: "subscription_recurring",
      billedAt: addDays(new Date(), 29),
      customData: s.customData(),
    })
    await pay(s, renewal)

    const invoices = await invoicesBySub(sub, "paddle")
    expect(invoices).toHaveLength(2)
    expect(invoices[1]).toMatchObject({
      reason: "subscription_update",
      commission: "50.00",
    })
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect((await expirationBySub(sub))!.expirationDate).toEqual(windowBefore)
    expect(emails()).toHaveLength(4)
  })

  it("renewal OUTSIDE the commission window earns nothing", async () => {
    const sub = newId("sub")
    await pay(
      s,
      buildTransaction({
        net: 10000,
        subscriptionId: sub,
        customData: s.customData(),
      })
    )
    const late = buildTransaction({
      net: 10000,
      subscriptionId: sub,
      origin: "subscription_recurring",
      billedAt: addDays(new Date(), 31),
      customData: s.customData(),
    })
    const res = await pay(s, late)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(late.id, "paddle")).toHaveLength(0)
  })

  it("a renewal WITHOUT custom_data keeps the original affiliate", async () => {
    const sub = newId("sub")
    await pay(
      s,
      buildTransaction({
        net: 10000,
        subscriptionId: sub,
        customData: s.customData(),
      })
    )
    const renewal = buildTransaction({
      net: 10000,
      subscriptionId: sub,
      origin: "subscription_recurring",
      billedAt: addDays(new Date(), 10),
    })
    await pay(s, renewal)
    const [inv] = await invoicesByTx(renewal.id, "paddle")
    expect(inv).toMatchObject({
      affiliateLinkId: s.link.id,
      commission: "50.00",
    })
  })

  it("a downgrade credit is a negative row (no email, no referral)", async () => {
    const sub = newId("sub")
    await pay(
      s,
      buildTransaction({
        net: 10000,
        subscriptionId: sub,
        customData: s.customData(),
      })
    )
    const credit = buildTransaction({
      net: -4000,
      subscriptionId: sub,
      origin: "subscription_update",
    })
    await pay(s, credit)

    const [inv] = await invoicesByTx(credit.id, "paddle")
    expect(inv).toMatchObject({
      amount: "-40.00",
      commission: "-20.00",
      reason: "subscription_update",
    })
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })
})
