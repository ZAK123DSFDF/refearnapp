import { describe, it, expect } from "vitest"
import { addDays } from "date-fns"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliate } from "@/db/schema"
import {
  createPaddleScenario,
  createPolarScenario,
  createStripeScenario,
} from "../helpers/factories"
import {
  buildCharge,
  buildCheckoutSession,
  buildInvoice,
  buildSubscriptionSession,
  stripeEvent,
} from "../helpers/stripe/stripeEvents"
import { sendStripeEvent } from "../helpers/stripe/sendStripe"
import {
  buildTransaction,
  paddleEvent,
} from "../helpers/paddle/paddleEvents"
import { sendPaddleEvent } from "../helpers/paddle/sendPaddle"
import { buildOrder, orderPaid } from "../helpers/polar/polarEvents"
import { sendPolarEvent } from "../helpers/polar/sendPolar"
import {
  expectCloseTo,
  invoicesByCustomer,
  invoicesByTx,
} from "../helpers/queries"
import { VELOCITY_LIMITS } from "@/lib/server/fraud/constants"

const withAlias = (email: string) => {
  const [local, domain] = email.split("@")
  return `${local}+self@${domain}`
}

async function setSignupIp(affiliateId: string, ip: string) {
  await db
    .update(affiliate)
    .set({ signupIp: ip })
    .where(eq(affiliate.id, affiliateId))
}

describe("webhook fraud evaluation", () => {
  it("Stripe checkout: flags self-referral + IP match (capped 100) and saves holdUntil", async () => {
    const s = await createStripeScenario()
    await db
      .update(affiliate)
      .set({ signupIp: "203.0.113.50" })
      .where(eq(affiliate.id, s.affiliate.id))
    await db
      .update((await import("@/db/schema")).organization)
      .set({ holdPeriodDays: 45 })
      .where(eq((await import("@/db/schema")).organization.id, s.orgId))

    const session = buildCheckoutSession({
      metadata: s.affiliateMetadata({
        email: withAlias(s.affiliate.email),
        buyerIp: "203.0.113.50",
      }),
    })
    await sendStripeEvent(stripeEvent("checkout.session.completed", session))

    const [inv] = await invoicesByCustomer(session.customer)
    expect(inv).toMatchObject({
      status: "flagged",
      suspicionScore: 100,
      suspicionReasons: ["self_referral_email", "ip_match"],
      buyerEmail: withAlias(s.affiliate.email).toLowerCase(),
      buyerIp: "203.0.113.50",
    })
    expectCloseTo(inv.holdUntil!, addDays(new Date(), 45))
  })

  it("Stripe checkout merges fraud fields onto an existing charge placeholder", async () => {
    const s = await createStripeScenario()
    await setSignupIp(s.affiliate.id, "203.0.113.51")

    const charge = buildCharge()
    await sendStripeEvent(stripeEvent("charge.succeeded", charge))

    const session = buildCheckoutSession({
      customer: charge.customer,
      metadata: s.affiliateMetadata({
        email: "clean@example.com",
        buyerIp: "203.0.113.51",
      }),
    })
    await sendStripeEvent(stripeEvent("checkout.session.completed", session))

    const [inv] = await invoicesByCustomer(charge.customer)
    expect(inv).toMatchObject({
      status: "pending",
      suspicionScore: 40,
      suspicionReasons: ["ip_match"],
      buyerEmail: "clean@example.com",
      buyerIp: "203.0.113.51",
    })
    expect(inv.holdUntil).not.toBeNull()
  })

  it("Stripe invoice.paid renewal sets holdUntil and skips velocity spike", async () => {
    const s = await createStripeScenario()
    const session = buildSubscriptionSession({
      metadata: s.affiliateMetadata({ email: "subscriber@example.com" }),
    })
    await sendStripeEvent(stripeEvent("checkout.session.completed", session))

    for (let i = 0; i < VELOCITY_LIMITS.affiliate + 2; i++) {
      const invoice = buildInvoice({
        customer: session.customer,
        subscription: session.subscription,
        customer_email: "subscriber@example.com",
      })
      await sendStripeEvent(stripeEvent("invoice.paid", invoice))
    }

    const invoices = await invoicesByCustomer(session.customer)
    const renewals = invoices.filter((i) => i.reason === "subscription_update")
    expect(renewals.length).toBeGreaterThan(0)
    expect(renewals[renewals.length - 1]).toMatchObject({
      status: "pending",
      suspicionScore: 0,
      suspicionReasons: [],
    })
    expect(renewals[renewals.length - 1].holdUntil).not.toBeNull()
  })

  it("Paddle transaction.completed records IP match and self-referral flags", async () => {
    const s = await createPaddleScenario({ org: { holdPeriodDays: 21 } })
    await setSignupIp(s.affiliate.id, "203.0.113.60")

    const tx = buildTransaction({
      customData: s.customData({
        email: "buyer@customer.test",
        buyerIp: "203.0.113.60",
      }),
    })
    await sendPaddleEvent(s.orgId, paddleEvent("transaction.completed", tx), {
      secret: s.secret,
    })

    const [inv] = await invoicesByTx(tx.id, "paddle")
    expect(inv).toMatchObject({
      status: "pending",
      suspicionScore: 40,
      suspicionReasons: ["ip_match"],
      buyerEmail: "buyer@customer.test",
      buyerIp: "203.0.113.60",
    })
    expectCloseTo(inv.holdUntil!, addDays(new Date(), 21))

    const selfTx = buildTransaction({
      customData: s.customData({
        email: s.affiliate.email,
        buyerIp: "198.51.100.77",
      }),
    })
    await sendPaddleEvent(
      s.orgId,
      paddleEvent("transaction.completed", selfTx),
      { secret: s.secret }
    )
    const [selfInv] = await invoicesByTx(selfTx.id, "paddle")
    expect(selfInv).toMatchObject({
      status: "flagged",
      suspicionScore: 80,
      suspicionReasons: ["self_referral_email"],
    })
  })

  it("Polar order.paid flags self-referral and stores clean buyer data", async () => {
    const s = await createPolarScenario({ org: { holdPeriodDays: 15 } })
    await setSignupIp(s.affiliate.id, "203.0.113.70")

    const flaggedOrder = buildOrder({
      metadata: s.affiliateMetadata({
        email: withAlias(s.affiliate.email),
        buyerIp: "203.0.113.70",
      }),
    })
    await sendPolarEvent(s.orgId, orderPaid(flaggedOrder), { secret: s.secret })

    const [inv] = await invoicesByTx(flaggedOrder.id, "polar")
    expect(inv).toMatchObject({
      status: "flagged",
      suspicionScore: 100,
      suspicionReasons: ["self_referral_email", "ip_match"],
      buyerIp: "203.0.113.70",
    })
    expectCloseTo(inv.holdUntil!, addDays(new Date(), 15))
  })
})
