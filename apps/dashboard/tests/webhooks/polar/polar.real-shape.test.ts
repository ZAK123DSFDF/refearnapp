import { describe, it, expect, beforeEach, vi } from "vitest"
import { addDays } from "date-fns"
import { sendEmail } from "@/lib/sendEmail"
import {
  createPolarScenario,
  createPromo,
  newId,
  setSubscriptionExpiration,
  type Scenario,
} from "../../helpers/factories"
import { listFixtureNames, microNow } from "../../helpers/polar/fixtures"
import {
  buildOrder,
  daysFromNow,
  freshEvent,
  orderPaid,
  refundEventFor,
} from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import {
  expectCloseTo,
  expirationBySub,
  invoicesBySub,
  invoicesByTx,
  promoByExternalId,
  referralsByOrg,
} from "../../helpers/queries"

/**
 * These tests send COMPLETE, Polar-shaped payloads (tests/fixtures/polar, API 2026-10):
 * full envelope, UUID ids, nested customer/product/subscription/discount, 6-digit timestamps, tax on top of net.
 */
describe("polar webhook with full fixture payloads", () => {
  let s: Scenario
  const send = (event: unknown) =>
    sendPolarEvent(s.orgId, event, { secret: s.secret })
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it.each(listFixtureNames())("fixture %s is accepted (200)", async (name) => {
    expect((await send(freshEvent(name))).status).toBe(200)
  })

  describe("orders", () => {
    it("commission is on the NET amount; tax and the gross total are ignored", async () => {
      const ev = freshEvent("order.paid.one-time", {
        metadata: s.affiliateMetadata(),
      })
      expect(ev.data.total_amount).toBe(10800) // $108.00 charged, $100.00 net
      await send(ev)
      expect((await invoicesByTx(ev.data.id))[0]).toMatchObject({
        amount: "100.00",
        commission: "50.00",
        reason: "one_time",
      })
    })

    it("a discounted order pays commission on what was actually paid (net $80, not subtotal $100)", async () => {
      const ev = freshEvent("order.paid.discount", {
        metadata: s.affiliateMetadata(),
      })
      expect([
        ev.data.subtotal_amount,
        ev.data.discount_amount,
        ev.data.net_amount,
      ]).toEqual([10000, 2000, 8000])
      await send(ev) // discount_id points at a discount we don't track → falls back to the cookie
      expect((await invoicesByTx(ev.data.id))[0]).toMatchObject({
        amount: "80.00",
        commission: "40.00",
        promotionCodeId: null,
      })
    })

    it("subscription flow: create (metadata on order AND subscription) → renewal (metadata only on the subscription)", async () => {
      // 20% in the cookie (org default is 50%), so a renewal that ignores subscription.metadata would be caught
      const meta = s.affiliateMetadata({ commissionValue: 20 })
      const create = freshEvent("order.paid.subscription-create", {
        metadata: meta,
      })
      create.data.subscription.metadata = meta
      await send(create)
      const subId: string = create.data.subscription_id

      // Polar copies checkout metadata to the subscription; the renewal order itself may carry none
      const renewal = freshEvent("order.paid.subscription-cycle", {
        metadata: {},
      })
      renewal.data.subscription_id = renewal.data.subscription.id = subId
      renewal.data.customer_id = renewal.data.customer.id =
        create.data.customer_id
      renewal.data.subscription.metadata = meta
      await send(renewal)

      const rows = await invoicesBySub(subId)
      expect(rows.map((r) => r.reason)).toEqual([
        "subscription_create",
        "subscription_update",
      ])
      expect(
        rows.every(
          (r) => r.affiliateLinkId === s.link.id && r.commission === "20.00"
        )
      ).toBe(true)
      expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    })

    it("6-digit timestamps are compared correctly with the commission window", async () => {
      const subId = newId("sub")
      await setSubscriptionExpiration(subId, daysFromNow(1))

      const inside = buildOrder({
        subscription_id: subId,
        created_at: microNow(daysFromNow(0.5)),
        metadata: s.affiliateMetadata(),
      })
      const outside = buildOrder({
        subscription_id: subId,
        created_at: microNow(daysFromNow(2)),
        metadata: s.affiliateMetadata(),
      })
      expect(inside.created_at).toMatch(/\.\d{6}Z$/)
      await send(orderPaid(inside))
      await send(orderPaid(outside))

      expect(await invoicesByTx(inside.id)).toHaveLength(1)
      expect(await invoicesByTx(outside.id)).toHaveLength(0)
    })

    it("extra metadata keys of other types (number, boolean) don't disturb the affiliate cookie", async () => {
      const ev = freshEvent("order.paid.one-time", {
        metadata: {
          ...s.affiliateMetadata(),
          plan_tier: 3,
          beta: true,
          ratio: 0.5,
        },
      })
      await send(ev)
      expect(await invoicesByTx(ev.data.id)).toHaveLength(1)
    })

    it.each([
      ["null", (c: any) => (c.email = null)],
      ["missing", (c: any) => delete c.email],
    ])(
      "customer.email %s → referral email falls back to <customerId>@polar.sh",
      async (_label, mutate) => {
        const ev = freshEvent("order.paid.one-time", {
          metadata: s.affiliateMetadata({ email: undefined }),
        })
        mutate(ev.data.customer)
        await send(ev)
        expect((await referralsByOrg(s.orgId))[0].signupEmail).toBe(
          `${ev.data.customer_id}@polar.sh`
        )
      }
    )

    it("order.created for a renewal that is still pending is ignored; the later order.paid records it once", async () => {
      const pending = freshEvent("order.created.pending-renewal", {
        metadata: s.affiliateMetadata(),
      })
      expect(pending.data).toMatchObject({ status: "pending", paid: false })
      await send(pending)
      expect(await invoicesByTx(pending.data.id)).toHaveLength(0)

      const paid = {
        ...pending,
        type: "order.paid",
        data: { ...pending.data, status: "paid", paid: true },
      }
      await send(paid)
      await send(paid)
      expect(await invoicesByTx(pending.data.id)).toHaveLength(1)
    })

    // The negative net_amount of this fixture is an ASSUMPTION (the docs only say "subscription_update with a
    // proration invoice"). Replace tests/fixtures/polar/order.created.proration-credit.json with a real
    // downgrade from the Polar sandbox as soon as you have one.
    it("downgrade credit fixture (assumed shape) → negative invoice and negative commission", async () => {
      const ev = freshEvent("order.created.proration-credit", {
        metadata: s.affiliateMetadata(),
      })
      await send(ev)
      expect((await invoicesByTx(ev.data.id))[0]).toMatchObject({
        amount: "-20.00",
        commission: "-10.00",
        reason: "subscription_update",
      })
    })

    it("a paid order sends the owner and the affiliate an email each", async () => {
      await send(
        freshEvent("order.paid.one-time", { metadata: s.affiliateMetadata() })
      )
      expect(vi.mocked(sendEmail).mock.calls.map(([m]) => m.to)).toEqual([
        s.owner.email,
        s.affiliate.email,
      ])
    })
  })

  describe("refunds (order.refunded keeps the original order and adds refunded_amount)", () => {
    it.each([
      {
        label: "partial 25%",
        cents: 2500,
        commission: "37.50",
        refunded: false,
      },
      {
        label: "partial 50%",
        cents: 5000,
        commission: "25.00",
        refunded: false,
      },
      { label: "full", cents: 10000, commission: "0.00", refunded: true },
    ])("$label", async ({ cents, commission, refunded }) => {
      const paid = freshEvent("order.paid.one-time", {
        metadata: s.affiliateMetadata(),
      })
      await send(paid)
      const refund = refundEventFor(paid.data, cents)
      expect(refund.data.status).toBe(
        refunded ? "refunded" : "partially_refunded"
      )
      await send(refund)

      const [inv] = await invoicesByTx(paid.data.id)
      expect(inv.commission).toBe(commission)
      expect(inv.refundedAt !== null).toBe(refunded)
    })

    it("two refund events of the same order (25% then 50% cumulative)", async () => {
      const paid = freshEvent("order.paid.one-time", {
        metadata: s.affiliateMetadata(),
      })
      await send(paid)
      await send(refundEventFor(paid.data, 2500))
      await send(refundEventFor(paid.data, 5000))
      expect((await invoicesByTx(paid.data.id))[0].commission).toBe("25.00")
    })

    it("a stale refund event arriving after a newer one does not raise the commission again", async () => {
      const paid = freshEvent("order.paid.one-time", {
        metadata: s.affiliateMetadata(),
      })
      await send(paid)
      await send(refundEventFor(paid.data, 5000)) // newer: 50% refunded → commission 25.00
      await send(refundEventFor(paid.data, 2500)) // older, arrives late → must be ignored
      expect((await invoicesByTx(paid.data.id))[0].commission).toBe("25.00")
    })
  })

  describe("subscription.created", () => {
    it("trial fixture: the commission window starts at trial_end (+30 days)", async () => {
      const trialEnd = daysFromNow(7)
      const ev = freshEvent("subscription.created.trial", {
        trial_end: microNow(trialEnd),
        metadata: s.affiliateMetadata(),
      })
      expect(ev.data.status).toBe("trialing")
      await send(ev)
      expectCloseTo(
        (await expirationBySub(ev.data.id))!.expirationDate,
        addDays(trialEnd, 30)
      )
    })
  })

  describe("discounts", () => {
    it("percentage / once → 10% promo", async () => {
      const ev = freshEvent("discount.created.percentage")
      await send(ev)
      expect(await promoByExternalId(s.orgId, ev.data.id)).toMatchObject({
        code: ev.data.code,
        discountType: "PERCENTAGE",
        discountValue: "10.00",
        isActive: true,
        affiliateId: null,
      })
    })

    it("percentage / repeating 3 months, 2550 basis points → 25.50%", async () => {
      const ev = freshEvent("discount.created.percentage-repeating")
      expect(ev.data).toMatchObject({
        duration: "repeating",
        duration_in_months: 3,
      })
      await send(ev)
      expect(
        (await promoByExternalId(s.orgId, ev.data.id))!.discountValue
      ).toBe("25.50")
    })

    it("fixed: reads `amounts` (usd preferred over eur) even though deprecated amount/currency are also present", async () => {
      const ev = freshEvent("discount.created.fixed")
      expect(ev.data).toMatchObject({
        amount: 500,
        currency: "usd",
        amounts: { usd: 500, eur: 450 },
      })
      await send(ev)
      expect(await promoByExternalId(s.orgId, ev.data.id)).toMatchObject({
        discountType: "FLAT_FEE",
        discountValue: "5.00",
        currency: "USD",
      })
    })

    it("discount.updated: new value, affiliate and commission settings kept", async () => {
      const ev = freshEvent("discount.updated.percentage")
      await createPromo(s.orgId, {
        externalId: ev.data.id,
        affiliateId: s.affiliate.id,
        commissionValue: "20.00",
        code: ev.data.code,
      })
      await send(ev)
      expect(await promoByExternalId(s.orgId, ev.data.id)).toMatchObject({
        discountValue: "15.00",
        affiliateId: s.affiliate.id,
        commissionValue: "20.00",
        isActive: true,
      })
    })

    it("discount.deleted (full discount object) soft-deletes the promo", async () => {
      const ev = freshEvent("discount.deleted.percentage")
      await createPromo(s.orgId, {
        externalId: ev.data.id,
        affiliateId: s.affiliate.id,
      })
      await send(ev)
      const promo = await promoByExternalId(s.orgId, ev.data.id)
      expect(promo).toMatchObject({ isActive: false })
      expect(promo!.deletedAt).not.toBeNull()
    })
  })
})
