import { describe, it, expect, beforeEach, vi } from "vitest"
import { sendEmail } from "@/lib/sendEmail"
import { db } from "@/db/drizzle"
import { exchangeRate } from "@/db/schema"
import {
  createStripeScenario,
  createPromo,
  newId,
  type Scenario,
} from "../../helpers/factories"
import {
  buildCheckoutSession,
  buildSubscriptionSession,
  buildInvoice,
  stripeEvent,
} from "../../helpers/stripe/stripeEvents"
import { sendStripeEvent } from "../../helpers/stripe/sendStripe"
import { stripeMocks } from "../../setup/stripeMock"
import {
  invoicesByCustomer,
  invoicesBySub,
  promoById,
  referralsByOrg,
} from "../../helpers/queries"

const send = (event: unknown) => sendStripeEvent(event)
// one sale = 2 emails (organization owner + affiliate)
const emails = () => vi.mocked(sendEmail).mock.calls.map(([m]) => m)

describe("stripe dedupe: checkout.session.completed", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createStripeScenario()
  })

  it("a retried delivery does NOT pay the affiliate twice", async () => {
    const session = buildCheckoutSession({
      amount_total: 10000,
      metadata: s.affiliateMetadata(),
    })
    const event = stripeEvent("checkout.session.completed", session)

    const first = await send(event)
    const retry = await send(event) // Stripe retry: same event id

    expect(first.status).toBe(200)
    expect(retry.status).toBe(200)
    expect(retry.json).toMatchObject({ duplicate: true })

    const invoices = await invoicesByCustomer(session.customer)
    expect(invoices).toHaveLength(1)
    expect(invoices[0]).toMatchObject({
      commission: "50.00",
      unpaidAmount: "50.00",
    })
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })

  it("promo-code sale: stats are counted once even if delivered three times", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: newId("promo"),
      affiliateId: s.affiliate.id,
      provider: "stripe",
      commissionValue: "20.00",
    })
    const session = buildCheckoutSession({
      amount_total: 10000,
      discounts: [{ coupon: null, promotion_code: promo.externalId }],
    })
    const event = stripeEvent("checkout.session.completed", session)
    await send(event)
    await send(event)
    await send(event)

    const invoices = await invoicesByCustomer(session.customer)
    expect(invoices).toHaveLength(1)
    expect(invoices[0]).toMatchObject({
      promotionCodeId: promo.id,
      affiliateLinkId: null,
      commission: "20.00",
    })
    const after = await promoById(promo.id)
    expect(after).toMatchObject({
      totalSales: 1,
      totalRevenueGenerated: "100.00",
    })
  })

  it("subscription checkout: the retry does no work at all (no second Stripe API call)", async () => {
    const session = buildSubscriptionSession({
      amount_total: 5000,
      metadata: s.affiliateMetadata(),
    })
    const event = stripeEvent("checkout.session.completed", session)
    await send(event)
    await send(event)

    expect(stripeMocks.retrieveSubscription).toHaveBeenCalledTimes(1)
    expect(await invoicesBySub(session.subscription, "stripe")).toHaveLength(1)
  })

  it("different events are still processed (two real purchases = two invoices)", async () => {
    const customer = newId("cus")
    const a = buildCheckoutSession({
      customer,
      metadata: s.affiliateMetadata(),
    })
    const b = buildCheckoutSession({
      customer,
      metadata: s.affiliateMetadata(),
    })
    await send(stripeEvent("checkout.session.completed", a))
    await send(stripeEvent("checkout.session.completed", b))
    expect(await invoicesByCustomer(customer)).toHaveLength(2)
  })

  it("a failed delivery is not marked done, so Stripe's retry is processed", async () => {
    // THB has no exchange rate in the test database → convertToUSD throws → 500
    const session = buildCheckoutSession({
      currency: "thb",
      amount_total: 20000,
      metadata: s.affiliateMetadata(),
    })
    const event = stripeEvent("checkout.session.completed", session)

    const failed = await send(event)
    expect(failed.status).toBe(500)
    expect(await invoicesByCustomer(session.customer)).toHaveLength(0)

    await db
      .insert(exchangeRate)
      .values({
        baseCurrency: "USD",
        targetCurrency: "THB",
        rate: "10",
        fetchedAt: new Date(),
      })
      .onConflictDoNothing()

    const retry = await send(event)
    expect(retry.status).toBe(200)
    const invoices = await invoicesByCustomer(session.customer)
    expect(invoices).toHaveLength(1)
    expect(invoices[0]).toMatchObject({ amount: "20.00", commission: "10.00" })
  })

  it("two simultaneous deliveries of the same event produce one invoice and one sale email", async () => {
    const session = buildCheckoutSession({ metadata: s.affiliateMetadata() })
    const event = stripeEvent("checkout.session.completed", session)

    const [a, b] = await Promise.all([send(event), send(event)])

    // the loser gets 200 (already done) or 409 (still running → Stripe retries later)
    expect([200, 409]).toContain(a.status)
    expect([200, 409]).toContain(b.status)
    expect(await invoicesByCustomer(session.customer)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })
})

describe("stripe dedupe: invoice.paid renewals", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createStripeScenario()
  })

  const subscribe = async () => {
    const session = buildSubscriptionSession({
      amount_total: 10000,
      metadata: s.affiliateMetadata(),
    })
    await send(stripeEvent("checkout.session.completed", session))
    return session
  }

  it("a retried invoice.paid adds ONE renewal commission, not one per delivery", async () => {
    const session = await subscribe()
    const invoice = buildInvoice({
      subscription: session.subscription,
      customer: session.customer,
      total_excluding_tax: 10000,
    })
    const event = stripeEvent("invoice.paid", invoice)
    await send(event)
    await send(event)
    await send(event)

    const rows = await invoicesBySub(session.subscription, "stripe")
    expect(rows).toHaveLength(2)
    expect(rows.map((r) => r.reason).sort()).toEqual([
      "subscription_create",
      "subscription_update",
    ])
    const renewal = rows.find((r) => r.reason === "subscription_update")!
    expect(renewal).toMatchObject({ amount: "100.00", commission: "50.00" })
    expect(emails()).toHaveLength(4) // checkout sale + one renewal sale
  })

  it("real renewals (different invoices) are all paid", async () => {
    const session = await subscribe()
    for (let i = 0; i < 2; i++) {
      await send(
        stripeEvent(
          "invoice.paid",
          buildInvoice({
            subscription: session.subscription,
            customer: session.customer,
          })
        )
      )
    }
    expect(await invoicesBySub(session.subscription, "stripe")).toHaveLength(3)
  })
})
