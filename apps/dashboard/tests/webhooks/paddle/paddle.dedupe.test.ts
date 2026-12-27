import { describe, it, expect, beforeEach, vi } from "vitest"
import { sendEmail } from "@/lib/sendEmail"
import { db } from "@/db/drizzle"
import { exchangeRate } from "@/db/schema"
import {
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
  invoicesByCustomer,
  invoicesByTx,
  promoById,
  referralsByOrg,
} from "../../helpers/queries"
import { eq } from "drizzle-orm"

const send = (s: PaddleScenario, event: unknown) =>
  sendPaddleEvent(s.orgId, event, { secret: s.secret })
const emails = () => vi.mocked(sendEmail).mock.calls.map(([m]) => m)

describe("paddle dedupe: transaction.completed", () => {
  let s: PaddleScenario
  beforeEach(async () => {
    s = await createPaddleScenario()
  })

  it("a retried delivery does NOT pay the affiliate twice", async () => {
    const tx = buildTransaction({ net: 10000, customData: s.customData() })
    const event = paddleEvent("transaction.completed", tx)

    const first = await send(s, event)
    const retry = await send(s, event) // Paddle retry: same event id

    expect(first.status).toBe(200)
    expect(retry.status).toBe(200)
    expect(retry.json).toMatchObject({ duplicate: true })

    const invoices = await invoicesByTx(tx.id, "paddle")
    expect(invoices).toHaveLength(1)
    expect(invoices[0]).toMatchObject({
      commission: "50.00",
      unpaidAmount: "50.00",
    })
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })

  it("the same transaction under a NEW event id (manual resend) is still one invoice", async () => {
    const tx = buildTransaction({ net: 10000, customData: s.customData() })
    await send(s, paddleEvent("transaction.completed", tx))
    const resend = await send(s, paddleEvent("transaction.completed", tx))

    expect(resend.status).toBe(200)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(1)
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })

  it("promo sale: stats are counted once even if delivered three times", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: newId("dsc"),
      affiliateId: s.affiliate.id,
      provider: "paddle",
      commissionValue: "20.00",
    })
    const tx = buildTransaction({ net: 10000, discountId: promo.externalId })
    const event = paddleEvent("transaction.completed", tx)
    await send(s, event)
    await send(s, event)
    await send(s, event)

    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(1)
    expect(await promoById(promo.id)).toMatchObject({
      totalSales: 1,
      totalRevenueGenerated: "100.00",
    })
  })

  it("different transactions are still processed (two real purchases = two invoices)", async () => {
    const customer = newId("ctm")
    const a = buildTransaction({
      customerId: customer,
      customData: s.customData(),
    })
    const b = buildTransaction({
      customerId: customer,
      customData: s.customData(),
    })
    await send(s, paddleEvent("transaction.completed", a))
    await send(s, paddleEvent("transaction.completed", b))
    expect(await invoicesByCustomer(customer, "paddle")).toHaveLength(2)
  })

  it("a failed delivery is not marked done, so Paddle's retry is processed", async () => {
    // SEK has no exchange rate in the test database → convertToUSD throws → 500
    const tx = buildTransaction({
      currency: "SEK",
      net: 20000,
      customData: s.customData(),
    })
    const event = paddleEvent("transaction.completed", tx)

    try {
      const failed = await send(s, event)
      expect(failed.status).toBe(500)
      expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)

      await db
        .insert(exchangeRate)
        .values({
          baseCurrency: "USD",
          targetCurrency: "SEK",
          rate: "10",
          fetchedAt: new Date(),
        })
        .onConflictDoNothing()

      const retry = await send(s, event)
      expect(retry.status).toBe(200)
      const invoices = await invoicesByTx(tx.id, "paddle")
      expect(invoices).toHaveLength(1)
      expect(invoices[0]).toMatchObject({
        amount: "20.00",
        commission: "10.00",
      })
    } finally {
      // don't leak the rate into other test files
      await db
        .delete(exchangeRate)
        .where(eq(exchangeRate.targetCurrency, "SEK"))
    }
  })

  it("simultaneous deliveries of the same event produce one invoice and one sale email", async () => {
    const tx = buildTransaction({ net: 10000, customData: s.customData() })
    const event = paddleEvent("transaction.completed", tx)

    const results = await Promise.all([
      send(s, event),
      send(s, event),
      send(s, event),
      send(s, event),
    ])

    // the loser gets 200 (already done) or 409 (still running → Paddle retries later)
    for (const r of results) expect([200, 409]).toContain(r.status)
    expect(results.some((r) => r.status === 200)).toBe(true)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(1)
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })

  it("dedupe is per organization: the same event id on another org's endpoint is processed", async () => {
    const other = await createPaddleScenario()
    const eventId = newId("evt")
    const a = buildTransaction({ customData: s.customData() })
    const b = buildTransaction({ customData: other.customData() })

    await send(s, paddleEvent("transaction.completed", a, { eventId }))
    await send(other, paddleEvent("transaction.completed", b, { eventId }))

    expect(await invoicesByTx(a.id, "paddle")).toHaveLength(1)
    expect(await invoicesByTx(b.id, "paddle")).toHaveLength(1)
  })

  it("normalizes flat-fee EUR discountValue to USD on discount.created", async () => {
    const externalId = newId("dsc")
    const event = paddleEvent("discount.created", {
      id: externalId,
      code: "EUR10OFF",
      type: "flat",
      amount: "1000", // €10.00
      currency_code: "EUR",
      status: "active",
      enabled_for_checkout: true,
    })

    const res = await send(s, event)
    expect(res.status).toBe(200)

    const saved = await db.query.promotionCodes.findFirst({
      where: (t, { eq, and }) =>
        and(eq(t.externalId, externalId), eq(t.organizationId, s.orgId)),
    })
    expect(saved).toMatchObject({
      discountType: "FLAT_FEE",
      discountValue: "12.50", // €10.00 / 0.8 = $12.50
      currency: "USD",
    })
  })
})
