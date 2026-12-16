import { describe, it, expect } from "vitest"
import { createStripeScenario } from "../../helpers/factories"
import {
  buildCheckoutSession,
  stripeEvent,
} from "../../helpers/stripe/stripeEvents"
import { sendStripeEvent, signStripe } from "../../helpers/stripe/sendStripe"
import { invoicesByCustomer, referralsByOrg } from "../../helpers/queries"

describe("stripe webhook: signature", () => {
  it("400 when the stripe-signature header is missing", async () => {
    const res = await sendStripeEvent(
      stripeEvent("checkout.session.completed", buildCheckoutSession()),
      { headers: {} }
    )
    expect(res.status).toBe(400)
    expect(res.json?.error).toBe("MISSING_WEBHOOK_CONFIG")
  })

  it("400 (not 500, so Stripe stops retrying) when signed with the wrong secret", async () => {
    const res = await sendStripeEvent(
      stripeEvent("checkout.session.completed", buildCheckoutSession()),
      { secret: "whsec_someone_else" }
    )
    expect(res.status).toBe(400)
    expect(res.json?.error).toBe("INVALID_SIGNATURE")
  })

  it("400 when the body was changed after signing", async () => {
    const original = JSON.stringify(
      stripeEvent("checkout.session.completed", buildCheckoutSession())
    )
    const tampered = JSON.stringify(
      stripeEvent(
        "checkout.session.completed",
        buildCheckoutSession({ amount_total: 99999999 })
      )
    )
    const res = await sendStripeEvent(null, {
      rawBody: tampered,
      headers: signStripe(original),
    })
    expect(res.status).toBe(400)
  })

  it("400 when the timestamp is too old (replay protection)", async () => {
    const body = JSON.stringify(
      stripeEvent("checkout.session.completed", buildCheckoutSession())
    )
    const stale = signStripe(
      body,
      undefined,
      Math.floor(Date.now() / 1000) - 3600
    )
    const res = await sendStripeEvent(null, { rawBody: body, headers: stale })
    expect(res.status).toBe(400)
  })

  it("writes nothing when the signature is invalid", async () => {
    const s = await createStripeScenario()
    const session = buildCheckoutSession({ metadata: s.affiliateMetadata() })
    await sendStripeEvent(stripeEvent("checkout.session.completed", session), {
      secret: "whsec_someone_else",
    })
    expect(await invoicesByCustomer(session.customer)).toHaveLength(0)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })

  it("acknowledges unknown event types with 200 and writes nothing", async () => {
    const s = await createStripeScenario()
    const res = await sendStripeEvent(
      stripeEvent("customer.created", { id: "cus_1", object: "customer" })
    )
    expect(res.status).toBe(200)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })
})
