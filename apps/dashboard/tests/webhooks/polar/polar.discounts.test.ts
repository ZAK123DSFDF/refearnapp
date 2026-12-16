import { describe, it, expect, beforeEach } from "vitest"
import {
  createPolarScenario,
  createPromo,
  type Scenario,
} from "../../helpers/factories"
import {
  buildDiscount,
  daysFromNow,
  discountCreated,
  discountDeleted,
  discountUpdated,
} from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import { promoByExternalId } from "../../helpers/queries"

describe("polar discount.* → promo code sync", () => {
  let s: Scenario
  const send = (event: unknown) =>
    sendPolarEvent(s.orgId, event, { secret: s.secret })

  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("discount.created (10% off) → new promo code, not yet assigned to any affiliate", async () => {
    const d = buildDiscount({
      code: "SAVE10",
      type: "percentage",
      basis_points: 1000,
    })
    expect((await send(discountCreated(d))).status).toBe(200)

    const promo = await promoByExternalId(s.orgId, d.id)
    expect(promo).toMatchObject({
      code: "SAVE10",
      provider: "polar",
      isActive: true,
      discountType: "PERCENTAGE",
      discountValue: "10.00",
      currency: "USD",
      commissionValue: "0.00",
      affiliateId: null,
    })
  })

  it("percentage in basis points: 2550 → 25.5%", async () => {
    const d = buildDiscount({ basis_points: 2550 })
    await send(discountCreated(d))
    expect((await promoByExternalId(s.orgId, d.id))!.discountValue).toBe(
      "25.50"
    )
  })

  it("fixed discount in USD: 500 cents → $5.00 flat", async () => {
    const d = buildDiscount({
      type: "fixed",
      amounts: { usd: 500 },
      basis_points: undefined,
    })
    await send(discountCreated(d))
    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      discountType: "FLAT_FEE",
      discountValue: "5.00",
      currency: "USD",
    })
  })

  it("fixed discount in another currency keeps that currency (EUR 450 → 4.50)", async () => {
    const d = buildDiscount({
      type: "fixed",
      amounts: { eur: 450 },
      basis_points: undefined,
    })
    await send(discountCreated(d))
    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      discountType: "FLAT_FEE",
      discountValue: "4.50",
      currency: "EUR",
    })
  })

  it("discount without a code is not tracked (it can't be an affiliate promo code)", async () => {
    const d = buildDiscount({ code: null })
    await send(discountCreated(d))
    expect(await promoByExternalId(s.orgId, d.id)).toBeNull()
  })

  it("redelivery of discount.created does not duplicate the promo", async () => {
    const d = buildDiscount({ code: "ONCE" })
    expect((await send(discountCreated(d))).status).toBe(200)
    expect((await send(discountCreated(d))).status).toBe(200) // would throw on a unique violation
    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      code: "ONCE",
    })
  })

  it("discount.updated changes the code/value but KEEPS the affiliate and commission settings", async () => {
    const d = buildDiscount({ code: "OLD" })
    const promo = await createPromo(s.orgId, {
      externalId: d.id,
      affiliateId: s.affiliate.id,
      commissionValue: "20.00",
      code: "OLD",
    })
    await send(discountUpdated({ ...d, code: "NEWCODE", basis_points: 3000 }))

    expect(await promoByExternalId(s.orgId, d.id)).toMatchObject({
      id: promo.id,
      code: "NEWCODE",
      discountValue: "30.00",
      affiliateId: s.affiliate.id,
      commissionValue: "20.00",
      commissionType: "PERCENTAGE",
    })
  })

  it("discount.updated that REMOVES the code deactivates the promo", async () => {
    const d = buildDiscount({ code: "GONE" })
    await createPromo(s.orgId, {
      externalId: d.id,
      affiliateId: s.affiliate.id,
      code: "GONE",
    })
    await send(discountUpdated({ ...d, code: null }))
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(false)
  })

  it("discount that already ended is created inactive", async () => {
    const d = buildDiscount({ ends_at: daysFromNow(-1).toISOString() })
    await send(discountCreated(d))
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(false)
  })

  it("discount with all redemptions used is inactive", async () => {
    const d = buildDiscount({ max_redemptions: 10, redemptions_count: 10 })
    await send(discountCreated(d))
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(false)
  })

  it("discount with redemptions left stays active", async () => {
    const d = buildDiscount({
      max_redemptions: 10,
      redemptions_count: 3,
      ends_at: daysFromNow(30).toISOString(),
    })
    await send(discountCreated(d))
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(true)
  })

  it("discount.updated re-activates a promo when the end date moves into the future", async () => {
    const d = buildDiscount({ ends_at: daysFromNow(-1).toISOString() })
    await send(discountCreated(d))
    await send(
      discountUpdated({ ...d, ends_at: daysFromNow(10).toISOString() })
    )
    expect((await promoByExternalId(s.orgId, d.id))!.isActive).toBe(true)
  })

  it("discount.deleted soft-deletes: inactive + deletedAt, row kept (invoices still reference it)", async () => {
    const d = buildDiscount()
    await createPromo(s.orgId, {
      externalId: d.id,
      affiliateId: s.affiliate.id,
    })
    await send(discountDeleted({ id: d.id }))
    const promo = await promoByExternalId(s.orgId, d.id)
    expect(promo).not.toBeNull()
    expect(promo!.isActive).toBe(false)
    expect(promo!.deletedAt).not.toBeNull()
  })

  it("discount.deleted for an unknown discount is a harmless no-op", async () => {
    expect((await send(discountDeleted({ id: "disc_unknown" }))).status).toBe(
      200
    )
  })

  it("the same Polar discount id in two organizations stays separate", async () => {
    const other = await createPolarScenario()
    const d = buildDiscount({ code: "BOTH" })
    await send(discountCreated(d))
    await sendPolarEvent(
      other.orgId,
      discountCreated({ ...d, code: "OTHERCODE" }),
      { secret: other.secret }
    )

    expect((await promoByExternalId(s.orgId, d.id))!.code).toBe("BOTH")
    expect((await promoByExternalId(other.orgId, d.id))!.code).toBe("OTHERCODE")

    await send(discountDeleted({ id: d.id }))
    expect((await promoByExternalId(other.orgId, d.id))!.isActive).toBe(true) // untouched
  })
})
