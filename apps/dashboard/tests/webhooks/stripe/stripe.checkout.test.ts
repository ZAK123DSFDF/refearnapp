import { describe, it, expect, beforeEach, vi } from "vitest"
import { addDays } from "date-fns"
import { sendEmail } from "@/lib/sendEmail"
import {
  createStripeScenario,
  createPromo,
  newId,
  type Scenario,
} from "../../helpers/factories"
import {
  buildCheckoutSession,
  buildSubscriptionSession,
  stripeEvent,
} from "../../helpers/stripe/stripeEvents"
import { sendStripeEvent } from "../../helpers/stripe/sendStripe"
import { stripeMocks } from "../../setup/stripeMock"
import {
  expectCloseTo,
  expirationBySub,
  invoicesByCustomer,
  referralsByOrg,
} from "../../helpers/queries"

const complete = (session: Record<string, any>) =>
  sendStripeEvent(stripeEvent("checkout.session.completed", session))

describe("stripe checkout.session.completed", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createStripeScenario()
  })

  it("one-time purchase: 50% of $100 → invoice and converted referral", async () => {
    const session = buildCheckoutSession({
      amount_total: 10000,
      metadata: s.affiliateMetadata(),
    })
    const res = await complete(session)
    expect(res.status).toBe(200)

    const [inv] = await invoicesByCustomer(session.customer)
    expect(inv).toMatchObject({
      paymentProvider: "stripe",
      subscriptionId: null,
      amount: "100.00",
      currency: "USD",
      commission: "50.00",
      paidAmount: "0.00",
      unpaidAmount: "50.00",
      affiliateLinkId: s.link.id,
      promotionCodeId: null,
      reason: "one_time",
    })

    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({
      affiliateId: s.affiliate.id,
      signupEmail: "buyer@example.com",
      totalRevenue: "100.00",
      commissionEarned: "50.00",
    })
    expect(refs[0].convertedAt).not.toBeNull()
  })

  it("flat-fee commission ignores the order size", async () => {
    const session = buildCheckoutSession({
      amount_total: 2500,
      metadata: s.affiliateMetadata({
        commissionType: "fixed",
        commissionValue: 7.5,
      }),
    })
    await complete(session)
    const [inv] = await invoicesByCustomer(session.customer)
    expect(inv).toMatchObject({ amount: "25.00", commission: "7.50" })
  })

  it("no affiliate attribution: 200 and nothing written", async () => {
    const session = buildCheckoutSession({ metadata: {} })
    const res = await complete(session)
    expect(res.status).toBe(200)
    expect(await invoicesByCustomer(session.customer)).toHaveLength(0)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })

  it("subscription with a 7-day trial: trial_start invoice, window = trial + 30 days", async () => {
    const start = Math.floor(Date.now() / 1000)
    stripeMocks.retrieveSubscription.mockResolvedValue({
      trial_start: start,
      trial_end: start + 7 * 86400,
    })
    const session = buildSubscriptionSession({
      amount_total: 0,
      metadata: s.affiliateMetadata(),
    })
    await complete(session)

    const [inv] = await invoicesByCustomer(session.customer)
    expect(inv).toMatchObject({
      reason: "trial_start",
      subscriptionId: session.subscription,
      commission: "0.00",
    })
    const exp = await expirationBySub(session.subscription)
    expectCloseTo(exp!.expirationDate, addDays(new Date(), 37))
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled()
  })

  it("promo code with a FLAT_FEE commission pays the fixed amount", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: newId("promo"),
      affiliateId: s.affiliate.id,
      provider: "stripe",
      commissionType: "FLAT_FEE",
      commissionValue: "15.00",
    })
    const session = buildCheckoutSession({
      amount_total: 50000,
      discounts: [{ coupon: null, promotion_code: promo.externalId }],
    })
    await complete(session)

    const [inv] = await invoicesByCustomer(session.customer)
    expect(inv).toMatchObject({ amount: "500.00", commission: "15.00" })
  })

  it("a paid sale still emails the affiliate and the owner", async () => {
    await complete(buildCheckoutSession({ metadata: s.affiliateMetadata() }))
    expect(vi.mocked(sendEmail)).toHaveBeenCalledTimes(2)
  })
})
