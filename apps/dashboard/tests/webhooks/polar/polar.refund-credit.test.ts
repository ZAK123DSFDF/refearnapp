import { describe, it, expect, beforeEach, vi } from "vitest"
import { sendEmail } from "@/lib/sendEmail"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliateInvoice } from "@/db/schema"
import {
  createPolarScenario,
  createPromo,
  newId,
  setSubscriptionExpiration,
  type Scenario,
} from "../../helpers/factories"
import {
  buildOrder,
  daysFromNow,
  orderCreated,
  orderPaid,
  orderRefunded,
} from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import {
  invoicesByTx,
  invoicesBySub,
  referralsByOrg,
} from "../../helpers/queries"

const send = (s: Scenario, event: unknown) =>
  sendPolarEvent(s.orgId, event, { secret: s.secret })

describe("polar order.refunded", () => {
  let s: Scenario
  let order: ReturnType<typeof buildOrder> // $100 order, 50% → $50.00 commission
  const refund = (refundedCents: number) =>
    send(s, orderRefunded({ ...order, refunded_amount: refundedCents }))

  beforeEach(async () => {
    s = await createPolarScenario()
    order = buildOrder({ net_amount: 10000, metadata: s.affiliateMetadata() })
    await send(s, orderPaid(order))
  })

  it("full refund: commission → 0 and the invoice is marked refunded", async () => {
    expect((await refund(10000)).status).toBe(200)
    const [inv] = await invoicesByTx(order.id)
    expect(inv).toMatchObject({ commission: "0.00", unpaidAmount: "0.00" })
    expect(inv.refundedAt).not.toBeNull()
  })

  it("partial refund (25%): commission scales down, invoice is NOT marked refunded", async () => {
    await refund(2500)
    const [inv] = await invoicesByTx(order.id)
    expect(inv).toMatchObject({
      commission: "37.50",
      unpaidAmount: "37.50",
      refundedAt: null,
    })
  })

  it("several partial refunds are cumulative and always computed from the ORIGINAL commission", async () => {
    await refund(2500) // 25% refunded → 37.50
    await refund(5000) // cumulative 50% → 25.00 (not 37.50 * 0.5)
    expect((await invoicesByTx(order.id))[0].commission).toBe("25.00")
  })

  it("redelivery of the same refund is idempotent", async () => {
    await refund(5000)
    await refund(5000)
    await refund(5000)
    expect((await invoicesByTx(order.id))[0].commission).toBe("25.00")
  })

  it("unpaid amount = new commission − what was already paid out", async () => {
    await db
      .update(affiliateInvoice)
      .set({ paidAmount: "10.00" })
      .where(eq(affiliateInvoice.transactionId, order.id))
    await refund(5000) // commission 25.00, already paid 10.00
    expect((await invoicesByTx(order.id))[0]).toMatchObject({
      commission: "25.00",
      paidAmount: "10.00",
      unpaidAmount: "15.00",
    })
  })

  it("unpaid amount never goes negative when more was paid than the new commission", async () => {
    await db
      .update(affiliateInvoice)
      .set({ paidAmount: "40.00" })
      .where(eq(affiliateInvoice.transactionId, order.id))
    await refund(5000) // new commission 25.00 < 40.00 paid
    expect((await invoicesByTx(order.id))[0]).toMatchObject({
      commission: "25.00",
      unpaidAmount: "0.00",
    })
  })

  it("refund of an order we never recorded is a harmless no-op", async () => {
    const unknown = buildOrder({ refunded_amount: 5000 })
    const res = await send(s, orderRefunded(unknown))
    expect(res.status).toBe(200)
    expect(await invoicesByTx(unknown.id)).toHaveLength(0)
  })

  it("refunded_amount 0 changes nothing", async () => {
    await refund(0)
    expect((await invoicesByTx(order.id))[0]).toMatchObject({
      commission: "50.00",
      refundedAt: null,
    })
  })

  it("refund does not create a second invoice or touch the referral", async () => {
    await refund(10000)
    expect(await invoicesByTx(order.id)).toHaveLength(1)
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
  })

  it("promo-attributed order: refund uses the promo's commission (20% → 10% of the order)", async () => {
    await createPromo(s.orgId, {
      externalId: "disc_refund",
      affiliateId: s.affiliate.id,
      commissionValue: "20.00",
    })
    const promoOrder = buildOrder({
      net_amount: 10000,
      discount_id: "disc_refund",
    })
    await send(s, orderPaid(promoOrder))
    expect((await invoicesByTx(promoOrder.id))[0].commission).toBe("20.00")

    await send(s, orderRefunded({ ...promoOrder, refunded_amount: 5000 }))
    expect((await invoicesByTx(promoOrder.id))[0].commission).toBe("10.00")
  })
})

describe("polar downgrade credits (negative orders)", () => {
  let s: Scenario
  let subId: string

  const credit = (overrides: Record<string, any> = {}) =>
    buildOrder({
      net_amount: -2000, // −$20.00
      subtotal_amount: -2000,
      total_amount: -2000,
      billing_reason: "subscription_update",
      subscription_id: subId,
      metadata: s.affiliateMetadata(),
      ...overrides,
    })

  beforeEach(async () => {
    s = await createPolarScenario()
    subId = newId("sub")
    // the original sale, so the subscription exists with a commission window
    await send(
      s,
      orderPaid(
        buildOrder({
          subscription_id: subId,
          net_amount: 10000,
          metadata: s.affiliateMetadata(),
        })
      )
    )
  })

  it("settled credit on order.created → negative invoice and negative commission (percentage plan)", async () => {
    const c = credit()
    await send(s, orderCreated(c))
    const [inv] = await invoicesByTx(c.id)
    expect(inv).toMatchObject({
      amount: "-20.00",
      commission: "-10.00",
      reason: "subscription_update",
      subscriptionId: subId,
    })
  })

  it("the same credit on order.paid is recorded too (negative net)", async () => {
    const c = credit()
    await send(s, orderPaid(c))
    expect((await invoicesByTx(c.id))[0]).toMatchObject({
      amount: "-20.00",
      commission: "-10.00",
    })
  })

  it("order.created followed by order.paid for the same credit → exactly one row", async () => {
    const c = credit()
    await send(s, orderCreated(c))
    await send(s, orderPaid(c))
    expect(await invoicesByTx(c.id)).toHaveLength(1)
  })

  it("order.created and order.paid arriving at the same time → exactly one row (redis lock)", async () => {
    const c = credit()
    await Promise.all([send(s, orderCreated(c)), send(s, orderPaid(c))])
    expect(await invoicesByTx(c.id)).toHaveLength(1)
  })

  it("flat-fee affiliates get a 0 commission on credits", async () => {
    const c = credit({
      metadata: s.affiliateMetadata({
        commissionType: "fixed",
        commissionValue: 10,
      }),
    })
    await send(s, orderCreated(c))
    expect((await invoicesByTx(c.id))[0]).toMatchObject({
      amount: "-20.00",
      commission: "0.00",
    })
  })

  it("credits don't add a referral or send commission emails", async () => {
    const referralsBefore = (await referralsByOrg(s.orgId)).length
    const emailsBefore = vi.mocked(sendEmail).mock.calls.length // the original sale already notified
    await send(s, orderCreated(credit()))
    expect(await referralsByOrg(s.orgId)).toHaveLength(referralsBefore)
    expect(vi.mocked(sendEmail).mock.calls.length).toBe(emailsBefore)
  })

  it("an unsettled credit on order.created is ignored", async () => {
    const c = credit({ paid: false, status: "pending" })
    await send(s, orderCreated(c))
    expect(await invoicesByTx(c.id)).toHaveLength(0)
  })

  it("a normal positive order.created is ignored (it is recorded on order.paid)", async () => {
    const o = buildOrder({
      net_amount: 5000,
      subscription_id: subId,
      metadata: s.affiliateMetadata(),
    })
    await send(s, orderCreated(o))
    expect(await invoicesByTx(o.id)).toHaveLength(0)
    await send(s, orderPaid(o))
    expect(await invoicesByTx(o.id)).toHaveLength(1)
  })

  it("credit without a subscription is ignored", async () => {
    const c = credit({ subscription_id: null })
    await send(s, orderCreated(c))
    expect(await invoicesByTx(c.id)).toHaveLength(0)
  })

  it("credit outside the commission window deducts nothing", async () => {
    const lateSub = newId("sub")
    await setSubscriptionExpiration(lateSub, daysFromNow(-1))
    const c = credit({ subscription_id: lateSub })
    await send(s, orderCreated(c))
    expect(await invoicesByTx(c.id)).toHaveLength(0)
  })

  it("credit with no attribution is ignored", async () => {
    const c = credit({ metadata: {}, subscription_id: newId("sub") })
    await send(s, orderCreated(c))
    expect(await invoicesByTx(c.id)).toHaveLength(0)
  })

  it("the subscription keeps its original sale plus the credit", async () => {
    await send(s, orderCreated(credit()))
    const rows = await invoicesBySub(subId)
    expect(rows.map((r) => r.amount).sort()).toEqual(["-20.00", "100.00"])
  })
})
