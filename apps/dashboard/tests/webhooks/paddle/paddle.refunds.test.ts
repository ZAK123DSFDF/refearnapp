import { describe, it, expect, beforeEach } from "vitest"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliateInvoice } from "@/db/schema"
import { createPaddleScenario, type PaddleScenario } from "../../helpers/factories"
import {
  buildAdjustment,
  buildTransaction,
  paddleEvent,
} from "../../helpers/paddle/paddleEvents"
import { sendPaddleEvent } from "../../helpers/paddle/sendPaddle"
import { invoicesByTx } from "../../helpers/queries"

const send = (s: PaddleScenario, event: unknown) =>
  sendPaddleEvent(s.orgId, event, { secret: s.secret })

describe("paddle refunds and chargebacks", () => {
  let s: PaddleScenario
  let tx: ReturnType<typeof buildTransaction>
  beforeEach(async () => {
    s = await createPaddleScenario()
    tx = buildTransaction({ net: 10000, customData: s.customData() }) // commission $50
    const res = await send(s, paddleEvent("transaction.completed", tx))
    expect(res.status).toBe(200)
  })

  const invoice = async () => (await invoicesByTx(tx.id, "paddle"))[0]
  const adjust = (
    type: "adjustment.created" | "adjustment.updated",
    o: Partial<Parameters<typeof buildAdjustment>[0]> & { subtotal: number }
  ) =>
    send(s, paddleEvent(type, buildAdjustment({ transactionId: tx.id, ...o })))

  it("partial refund (approved on review): commission drops by the refunded share", async () => {
    await adjust("adjustment.updated", { subtotal: 2500 })
    expect(await invoice()).toMatchObject({
      commission: "37.50",
      unpaidAmount: "37.50",
      originalCommission: "50.00",
      refundedAt: null,
    })
  })

  it("an AUTO-APPROVED refund arrives as adjustment.created and is applied", async () => {
    await adjust("adjustment.created", { subtotal: 10000 })
    const inv = await invoice()
    expect(inv).toMatchObject({ commission: "0.00", unpaidAmount: "0.00" })
    expect(inv.refundedAt).not.toBeNull()
  })

  it("two partial refunds add up (not compound)", async () => {
    await adjust("adjustment.created", { subtotal: 2500 })
    await adjust("adjustment.created", { subtotal: 2500 })
    expect(await invoice()).toMatchObject({
      commission: "25.00",
      originalCommission: "50.00",
      refundedAt: null,
    })
  })

  it("a partial refund followed by the remainder ends fully refunded", async () => {
    await adjust("adjustment.created", { subtotal: 4000 })
    await adjust("adjustment.created", { subtotal: 6000 })
    const inv = await invoice()
    expect(inv.commission).toBe("0.00")
    expect(inv.refundedAt).not.toBeNull()
  })

  it("type 'full' refunds everything regardless of the amount fields", async () => {
    await adjust("adjustment.created", { subtotal: 1, type: "full" })
    expect((await invoice()).commission).toBe("0.00")
  })

  it("pending_approval changes nothing; the approval then applies once", async () => {
    const id = "adj_" + "a".repeat(26)
    await adjust("adjustment.created", { id, subtotal: 2500, status: "pending_approval" })
    expect((await invoice()).commission).toBe("50.00")

    await adjust("adjustment.updated", { id, subtotal: 2500, status: "approved" })
    expect((await invoice()).commission).toBe("37.50")
  })

  it("the same adjustment seen as created AND updated is applied once", async () => {
    const id = "adj_" + "b".repeat(26)
    await adjust("adjustment.created", { id, subtotal: 2500 })
    await adjust("adjustment.updated", { id, subtotal: 2500 })
    expect((await invoice()).commission).toBe("37.50")
  })

  it("a retried delivery of the same refund event is applied once", async () => {
    const event = paddleEvent(
      "adjustment.created",
      buildAdjustment({ transactionId: tx.id, subtotal: 2500 })
    )
    await send(s, event)
    await send(s, event)
    expect((await invoice()).commission).toBe("37.50")
  })

  it("a rejected refund changes nothing", async () => {
    await adjust("adjustment.updated", { subtotal: 5000, status: "rejected" })
    expect((await invoice()).commission).toBe("50.00")
  })

  it("a chargeback claws the commission back", async () => {
    await adjust("adjustment.created", { subtotal: 10000, action: "chargeback", type: "full" })
    expect((await invoice()).commission).toBe("0.00")
  })

  it("credits are not refunds", async () => {
    await adjust("adjustment.created", { subtotal: 5000, action: "credit" })
    expect((await invoice()).commission).toBe("50.00")
  })

  it("already-paid commission is respected: unpaid never goes below zero", async () => {
    await db
      .update(affiliateInvoice)
      .set({ paidAmount: "20.00", unpaidAmount: "30.00" })
      .where(eq(affiliateInvoice.id, (await invoice()).id))

    await adjust("adjustment.created", { subtotal: 2500 })
    expect(await invoice()).toMatchObject({
      commission: "37.50",
      paidAmount: "20.00",
      unpaidAmount: "17.50",
    })
  })

  it("a refund for an unknown transaction is acknowledged", async () => {
    const res = await send(
      s,
      paddleEvent(
        "adjustment.created",
        buildAdjustment({ transactionId: "txn_" + "z".repeat(26), subtotal: 100 })
      )
    )
    expect(res.status).toBe(200)
  })
})
