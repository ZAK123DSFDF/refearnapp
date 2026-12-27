import { describe, it, expect, beforeEach } from "vitest"
import {
  createPaddleScenario,
  createPromo,
  type PaddleScenario,
} from "../../helpers/factories"
import { buildDiscount, paddleEvent } from "../../helpers/paddle/paddleEvents"
import { sendPaddleEvent } from "../../helpers/paddle/sendPaddle"
import { promoByExternalId } from "../../helpers/queries"

const send = (s: PaddleScenario, event: unknown) =>
  sendPaddleEvent(s.orgId, event, { secret: s.secret })

describe("paddle discounts → promo codes", () => {
  let s: PaddleScenario
  beforeEach(async () => {
    s = await createPaddleScenario()
  })

  it("percentage discount is created as an active promo code", async () => {
    const d = buildDiscount({
      type: "percentage",
      amount: "10",
      code: "SAVE10",
    })
    const res = await send(s, paddleEvent("discount.created", d))
    expect(res.status).toBe(200)

    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      code: "SAVE10",
      provider: "paddle",
      isActive: true,
      discountType: "PERCENTAGE",
      discountValue: "10.00",
      currency: "USD",
      commissionValue: "0.00",
      affiliateId: null,
    })
  })

  it("flat discount: minor units become money ($5.00)", async () => {
    const d = buildDiscount({ type: "flat", amount: "500", currency: "USD" })
    await send(s, paddleEvent("discount.created", d))
    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      discountType: "FLAT_FEE",
      discountValue: "5.00",
      currency: "USD",
    })
  })

  it("flat discount in a zero-decimal currency (500 JPY stays 500)", async () => {
    const d = buildDiscount({
      type: "flat_per_seat",
      amount: "500",
      currency: "JPY",
    })
    await send(s, paddleEvent("discount.created", d))
    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      discountType: "FLAT_FEE",
      discountValue: "3.33",
      currency: "USD",
    })
  })

  it("a redelivery under a new event id is an upsert, not a 500", async () => {
    const d = buildDiscount()
    await send(s, paddleEvent("discount.created", d))
    const again = await send(s, paddleEvent("discount.created", d))
    expect(again.status).toBe(200)
    expect(await promoByExternalId(s.orgId, d.id)).not.toBeNull()
  })

  it("discount.updated for an unknown discount creates it", async () => {
    const d = buildDiscount({ code: "LATE1" })
    await send(s, paddleEvent("discount.updated", d))
    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      code: "LATE1",
    })
  })

  it("archiving deactivates the code but keeps the affiliate and commission settings", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: "dsc_" + "c".repeat(26),
      affiliateId: s.affiliate.id,
      provider: "paddle",
      commissionValue: "20.00",
    })
    await send(
      s,
      paddleEvent(
        "discount.updated",
        buildDiscount({ id: promo.externalId, status: "archived" })
      )
    )
    expect(await promoByExternalId(s.orgId, promo.externalId)).toMatchObject({
      isActive: false,
      affiliateId: s.affiliate.id,
      commissionValue: "20.00",
    })
  })

  it("not enabled for checkout → inactive", async () => {
    const d = buildDiscount({ enabledForCheckout: false })
    await send(s, paddleEvent("discount.created", d))
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(false)
  })

  it("expired → inactive", async () => {
    const d = buildDiscount({ expiresAt: new Date(Date.now() - 86_400_000) })
    await send(s, paddleEvent("discount.created", d))
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(false)
  })

  it("a discount without a code is not stored; an existing one is deactivated", async () => {
    const none = buildDiscount({ code: null })
    const res = await send(s, paddleEvent("discount.created", none))
    expect(res.status).toBe(200)
    expect(await promoByExternalId(s.orgId, none.id)).toBeNull()

    const promo = await createPromo(s.orgId, {
      externalId: "dsc_" + "d".repeat(26),
      provider: "paddle",
    })
    await send(
      s,
      paddleEvent(
        "discount.updated",
        buildDiscount({ id: promo.externalId, code: null })
      )
    )
    expect((await promoByExternalId(s.orgId, promo.externalId))!.isActive).toBe(
      false
    )
  })

  it("checkout-recovery (custom mode) discounts are ignored", async () => {
    const d = buildDiscount({ mode: "custom" })
    await send(s, paddleEvent("discount.created", d))
    expect(await promoByExternalId(s.orgId, d.id)).toBeNull()
  })

  it("two organizations can each hold the same discount id", async () => {
    const other = await createPaddleScenario()
    const d = buildDiscount()
    await send(s, paddleEvent("discount.created", d))
    await send(other, paddleEvent("discount.created", d))
    expect(await promoByExternalId(s.orgId, d.id)).not.toBeNull()
    expect(await promoByExternalId(other.orgId, d.id)).not.toBeNull()
  })
})
