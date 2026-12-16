import { describe, it, expect, beforeEach, vi } from "vitest"
import { sendEmail } from "@/lib/sendEmail"
import {
  createPolarScenario,
  createReferral,
  type Scenario,
} from "../../helpers/factories"
import { buildOrder, orderPaid } from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import { invoicesByTx, referralsByOrg } from "../../helpers/queries"

const pay = (s: Scenario, order: Record<string, any>) =>
  sendPolarEvent(s.orgId, orderPaid(order), { secret: s.secret })
const emails = () => vi.mocked(sendEmail).mock.calls.map(([m]) => m)

describe("polar referral conversion", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("converts the EXISTING signup referral instead of creating a new one", async () => {
    const signup = await createReferral({
      orgId: s.orgId,
      affiliateId: s.affiliate.id,
      affiliateLinkId: s.link.id,
      signupEmail: "buyer@example.com",
    })
    await pay(
      s,
      buildOrder({
        net_amount: 10000,
        metadata: s.affiliateMetadata({ email: "Buyer@Example.com" }),
      })
    )

    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({
      id: signup.id,
      totalRevenue: "100.00",
      commissionEarned: "50.00",
    })
    expect(refs[0].convertedAt).not.toBeNull()
  })

  it("a signup referral of a DIFFERENT affiliate is not hijacked", async () => {
    const other = await createPolarScenario()
    await createReferral({
      orgId: s.orgId,
      affiliateId: other.affiliate.id, // another affiliate signed this person up
      affiliateLinkId: other.link.id,
      signupEmail: "buyer@example.com",
    })
    await pay(s, buildOrder({ metadata: s.affiliateMetadata() }))

    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(2)
    expect(refs.filter((r) => r.convertedAt).map((r) => r.affiliateId)).toEqual(
      [s.affiliate.id]
    )
  })

  it("an already-converted referral is not overwritten by a later purchase", async () => {
    await pay(
      s,
      buildOrder({ net_amount: 10000, metadata: s.affiliateMetadata() })
    )
    await pay(
      s,
      buildOrder({ net_amount: 4000, metadata: s.affiliateMetadata() })
    ) // same email, new customer order
    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(2)
    expect(refs.map((r) => r.totalRevenue).sort()).toEqual(["100.00", "40.00"])
  })
})

describe("polar sale notifications", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("emails the organization owner AND the affiliate about the commission", async () => {
    await pay(
      s,
      buildOrder({ net_amount: 10000, metadata: s.affiliateMetadata() })
    )

    const sent = emails()
    expect(sent.map((m) => m.to)).toEqual([s.owner.email, s.affiliate.email])
    expect(sent[0].subject).toContain("$50.00") // owner: amount is in the subject
    expect(sent[0].html).toContain(s.affiliate.name)
    expect(sent[1].html).toContain("$50.00") // affiliate: amount is in the body
    expect(sent[1].subject).toContain(s.org.name)
  })

  it("no emails when the commission is 0 (the invoice is still recorded)", async () => {
    const order = buildOrder({
      net_amount: 10000,
      metadata: s.affiliateMetadata({ commissionValue: 0 }),
    })
    await pay(s, order)
    expect(emails()).toHaveLength(0)
    expect((await invoicesByTx(order.id))[0].commission).toBe("0.00")
  })

  it("an email failure never fails the webhook or loses the invoice", async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("SMTP down"))
    const order = buildOrder({ metadata: s.affiliateMetadata() })
    const res = await pay(s, order)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(order.id)).toHaveLength(1)
  })

  it("renewals notify again (one pair of emails per paid commission)", async () => {
    const sub = "sub_notify_1"
    await pay(
      s,
      buildOrder({ subscription_id: sub, metadata: s.affiliateMetadata() })
    )
    await pay(
      s,
      buildOrder({ subscription_id: sub, metadata: s.affiliateMetadata() })
    )
    expect(emails()).toHaveLength(4)
  })
})

describe("polar idempotency (Polar retries failed deliveries)", () => {
  let s: Scenario
  beforeEach(async () => {
    s = await createPolarScenario()
  })

  it("the same order.paid delivered twice in a row → one invoice, one referral, one pair of emails", async () => {
    const order = buildOrder({ metadata: s.affiliateMetadata() })
    await pay(s, order)
    const second = await pay(s, order)

    expect(second.status).toBe(200)
    expect(await invoicesByTx(order.id)).toHaveLength(1)
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect(emails()).toHaveLength(2)
  })

  // KNOWN BUG (found while writing these tests): affiliate_invoice has no unique index on
  // (payment_provider, transaction_id). The handler protects against duplicates with "check, then insert",
  // which simultaneous deliveries can all pass → several invoices (and referrals) = commission paid several times.
  // Measured here: 8 parallel deliveries of one order created between 1 and 8 invoices.
  //
  it("8 identical deliveries AT THE SAME TIME → still exactly one invoice and one referral", async () => {
    for (let round = 0; round < 4; round++) {
      const fresh = await createPolarScenario()
      const order = buildOrder({ metadata: fresh.affiliateMetadata() })
      await Promise.all(Array.from({ length: 8 }, () => pay(fresh, order)))
      expect(await invoicesByTx(order.id)).toHaveLength(1)
      expect(await referralsByOrg(fresh.orgId)).toHaveLength(1)
    }
  })
})
