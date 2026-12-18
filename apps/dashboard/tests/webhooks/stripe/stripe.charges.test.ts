import { describe, it, expect, beforeEach } from "vitest"
import {
  createStripeScenario,
  newId,
  type Scenario,
} from "../../helpers/factories"
import {
  buildCharge,
  buildCheckoutSession,
  stripeEvent,
} from "../../helpers/stripe/stripeEvents"
import { sendStripeEvent } from "../../helpers/stripe/sendStripe"
import { invoicesByCustomer, invoicesByTx } from "../../helpers/queries"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliateInvoice } from "@/db/schema"

const send = (event: unknown) => sendStripeEvent(event)

const refundEvent = (
  charge: Record<string, any>,
  amountRefunded: number,
  refunded = false
) =>
  stripeEvent("charge.refunded", {
    ...charge,
    amount_refunded: amountRefunded,
    refunded,
  })

describe("stripe charge.succeeded dedupe", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createStripeScenario()
  })

  it("a retried charge.succeeded creates one placeholder", async () => {
    const charge = buildCharge()
    const event = stripeEvent("charge.succeeded", charge)
    await send(event)
    await send(event)
    const rows = await invoicesByTx(charge.id, "stripe")
    expect(rows).toHaveLength(1)
    expect(rows[0].reason).toBe("placeholder_from_charge")
  })

  it("the same charge in two DIFFERENT events still gives one row", async () => {
    const charge = buildCharge()
    await send(stripeEvent("charge.succeeded", charge))
    await send(stripeEvent("charge.succeeded", charge))
    expect(await invoicesByTx(charge.id, "stripe")).toHaveLength(1)
  })

  it("charge first, checkout second: one merged row carrying the charge id", async () => {
    const customer = newId("cus")
    const charge = buildCharge({ customer })
    await send(stripeEvent("charge.succeeded", charge))

    const session = buildCheckoutSession({
      customer,
      metadata: s.affiliateMetadata(),
    })
    const event = stripeEvent("checkout.session.completed", session)
    await send(event)
    await send(event)

    const rows = await invoicesByCustomer(customer)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      transactionId: charge.id,
      reason: "one_time",
      commission: "50.00",
    })
  })

  it("checkout first, charge second: the charge id is attached, no extra row", async () => {
    const customer = newId("cus")
    const session = buildCheckoutSession({
      customer,
      metadata: s.affiliateMetadata(),
    })
    await send(stripeEvent("checkout.session.completed", session))

    const charge = buildCharge({ customer })
    const event = stripeEvent("charge.succeeded", charge)
    await send(event)
    await send(event)

    const rows = await invoicesByCustomer(customer)
    expect(rows).toHaveLength(1)
    expect(rows[0].transactionId).toBe(charge.id)
  })
})

describe("stripe charge.refunded dedupe", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createStripeScenario()
  })

  // a paid $100 one-time sale: $50 commission, row linked to the charge
  const paidCharge = async () => {
    const customer = newId("cus")
    const charge = buildCharge({ customer, amount: 10000 })
    await send(stripeEvent("charge.succeeded", charge))
    await send(
      stripeEvent(
        "checkout.session.completed",
        buildCheckoutSession({
          customer,
          amount_total: 10000,
          metadata: s.affiliateMetadata(),
        })
      )
    )
    return charge
  }

  it("a retried partial refund reduces the commission once", async () => {
    const charge = await paidCharge()
    const refund = stripeEvent("charge.refunded", {
      ...charge,
      amount_refunded: 2500,
      refunded: false,
    })
    await send(refund)
    await send(refund)
    await send(refund)

    const [inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv.commission).toBe("37.50") // 50 - 25%, applied once (not 28.13)
    expect(inv.unpaidAmount).toBe("37.50")
    expect(inv.refundedAt).toBeNull()
  })

  it("a full refund zeroes the commission and marks the invoice refunded", async () => {
    const charge = await paidCharge()
    const refund = stripeEvent("charge.refunded", {
      ...charge,
      amount_refunded: 10000,
      refunded: true,
    })
    await send(refund)
    await send(refund)

    const [inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv.commission).toBe("0.00")
    expect(inv.refundedAt).not.toBeNull()
  })

  it("a refund for an unknown charge is acknowledged and changes nothing", async () => {
    const res = await send(
      stripeEvent("charge.refunded", buildCharge({ amount_refunded: 500 }))
    )
    expect(res.status).toBe(200)
  })

  it("two partial refunds are cumulative, not compounded", async () => {
    const charge = await paidCharge() // $100 sale, $50 commission

    await send(refundEvent(charge, 2500)) // 25% refunded so far
    let [inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv.commission).toBe("37.50")
    expect(inv.originalCommission).toBe("50.00")

    await send(refundEvent(charge, 5000)) // 50% refunded so far (cumulative)
    ;[inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv.commission).toBe("25.00") // compounding would give 18.75
    expect(inv.originalCommission).toBe("50.00")
    expect(inv.refundedAt).toBeNull()
  })

  it("refunds delivered out of order never raise the commission back", async () => {
    const charge = await paidCharge()
    await send(refundEvent(charge, 5000)) // the later refund arrives first
    await send(refundEvent(charge, 2500)) // the older one arrives late

    const [inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv.commission).toBe("25.00")
  })

  it("after a partial payout, unpaid = new commission - already paid", async () => {
    const charge = await paidCharge()
    const [before] = await invoicesByTx(charge.id, "stripe")
    await db
      .update(affiliateInvoice)
      .set({ paidAmount: "20.00" })
      .where(eq(affiliateInvoice.id, before.id))

    await send(refundEvent(charge, 5000))
    const [inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv).toMatchObject({
      commission: "25.00",
      paidAmount: "20.00",
      unpaidAmount: "5.00",
    })
  })

  it("a partial refund followed by the full refund ends at 0 and is marked refunded", async () => {
    const charge = await paidCharge()
    await send(refundEvent(charge, 2500))
    await send(refundEvent(charge, 10000, true))

    const [inv] = await invoicesByTx(charge.id, "stripe")
    expect(inv.commission).toBe("0.00")
    expect(inv.refundedAt).not.toBeNull()
  })
})
