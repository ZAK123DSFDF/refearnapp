import { describe, it, expect, beforeEach } from "vitest"
import { addDays } from "date-fns"
import {
  createPolarScenario,
  createPromo,
  newId,
  setSubscriptionExpiration,
  type Scenario,
} from "../../helpers/factories"
import {
  buildOrder,
  buildSubscription,
  daysFromNow,
  orderPaid,
  subscriptionCreated,
} from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import {
  expectCloseTo,
  expirationBySub,
  invoicesBySub,
  invoicesByTx,
  referralsByOrg,
} from "../../helpers/queries"

const pay = (s: Scenario, order: Record<string, any>) =>
  sendPolarEvent(s.orgId, orderPaid(order), { secret: s.secret })
const subCreated = (s: Scenario, sub: Record<string, any>) =>
  sendPolarEvent(s.orgId, subscriptionCreated(sub), { secret: s.secret })

describe("polar subscriptions: first payment & renewals", () => {
  let s: Scenario
  let subId: string
  beforeEach(async () => {
    s = await createPolarScenario() // org: 50%, commission window = 30 days
    subId = newId("sub")
  })

  it("first order: subscription_create + commission window starts (now + 30 days)", async () => {
    const order = buildOrder({
      subscription_id: subId,
      billing_reason: "subscription_create",
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)

    const [inv] = await invoicesByTx(order.id)
    expect(inv).toMatchObject({
      reason: "subscription_create",
      subscriptionId: subId,
      commission: "50.00",
    })

    const exp = await expirationBySub(subId)
    expect(exp).not.toBeNull()
    expectCloseTo(exp!.expirationDate, addDays(new Date(), 30))
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
  })

  it("renewal inside the window: subscription_update, same link, no second referral, window not extended", async () => {
    const first = buildOrder({
      subscription_id: subId,
      metadata: s.affiliateMetadata(),
    })
    await pay(s, first)
    const windowBefore = (await expirationBySub(subId))!.expirationDate

    const renewal = buildOrder({
      subscription_id: subId,
      billing_reason: "subscription_cycle",
      metadata: s.affiliateMetadata(),
    })
    await pay(s, renewal)

    const invoices = await invoicesBySub(subId)
    expect(invoices.map((i) => i.reason)).toEqual([
      "subscription_create",
      "subscription_update",
    ])
    expect(
      invoices.every(
        (i) => i.affiliateLinkId === s.link.id && i.commission === "50.00"
      )
    ).toBe(true)
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect((await expirationBySub(subId))!.expirationDate).toEqual(windowBefore)
  })

  it("renewal with NO metadata is still attributed through the first invoice", async () => {
    await pay(
      s,
      buildOrder({ subscription_id: subId, metadata: s.affiliateMetadata() })
    )
    const renewal = buildOrder({
      subscription_id: subId,
      billing_reason: "subscription_cycle",
      metadata: {},
    })
    await pay(s, renewal)

    const [inv] = await invoicesByTx(renewal.id)
    expect(inv).toMatchObject({
      reason: "subscription_update",
      affiliateLinkId: s.link.id,
      commission: "50.00",
    })
  })

  // CHARACTERIZATION of current behaviour: when a renewal has no metadata, the commission comes from the
  // ORGANIZATION settings, not from the value stored in the first cookie. If that is not what you want
  // (e.g. commission should be frozen at the first sale), this test is the one to change.
  it("renewal fallback uses the organization's commission, not the first cookie's value", async () => {
    await pay(
      s,
      buildOrder({
        subscription_id: subId,
        metadata: s.affiliateMetadata({ commissionValue: 20 }),
      })
    )
    const renewal = buildOrder({ subscription_id: subId, metadata: {} })
    await pay(s, renewal)

    const invoices = await invoicesBySub(subId)
    expect(invoices[0].commission).toBe("20.00") // first sale: the cookie's 20%
    expect((await invoicesByTx(renewal.id))[0].commission).toBe("50.00") // renewal: org default 50%
  })

  it("renewal attributed through a promo keeps using the promo's commission", async () => {
    await createPromo(s.orgId, {
      externalId: "disc_sub",
      affiliateId: s.affiliate.id,
      commissionValue: "20.00",
    })
    await pay(
      s,
      buildOrder({ subscription_id: subId, discount_id: "disc_sub" })
    )
    const renewal = buildOrder({
      subscription_id: subId,
      discount_id: null,
      metadata: {},
    })
    await pay(s, renewal)
    expect((await invoicesByTx(renewal.id))[0]).toMatchObject({
      commission: "20.00",
      reason: "subscription_update",
    })
  })

  it("subscription via promo: the window uses the PROMO's duration (2 weeks)", async () => {
    await createPromo(s.orgId, {
      externalId: "disc_2w",
      affiliateId: s.affiliate.id,
      durationValue: 2,
      durationUnit: "week",
    })
    await pay(s, buildOrder({ subscription_id: subId, discount_id: "disc_2w" }))
    expectCloseTo(
      (await expirationBySub(subId))!.expirationDate,
      addDays(new Date(), 14)
    )
  })
})

describe("polar subscriptions: commission window (e.g. 'first 30 days')", () => {
  let s: Scenario
  let subId: string
  beforeEach(async () => {
    s = await createPolarScenario()
    subId = newId("sub")
  })

  it("no commission once the window has ended", async () => {
    await setSubscriptionExpiration(subId, daysFromNow(-1))
    const order = buildOrder({
      subscription_id: subId,
      metadata: s.affiliateMetadata(),
    })
    const res = await pay(s, order)
    expect(res.status).toBe(200)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("the ORDER's date decides, not the processing time: a late-delivered old order still counts", async () => {
    await setSubscriptionExpiration(subId, daysFromNow(1))
    const order = buildOrder({
      subscription_id: subId,
      created_at: daysFromNow(-1).toISOString(),
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(1)
  })

  it("an order dated after the window end is skipped", async () => {
    await setSubscriptionExpiration(subId, daysFromNow(1))
    const order = buildOrder({
      subscription_id: subId,
      created_at: daysFromNow(2).toISOString(),
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("expired window: no referral is touched either", async () => {
    await setSubscriptionExpiration(subId, daysFromNow(-5))
    await pay(
      s,
      buildOrder({ subscription_id: subId, metadata: s.affiliateMetadata() })
    )
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })
})

describe("polar subscriptions: trials (subscription.created)", () => {
  let s: Scenario
  let subId: string
  beforeEach(async () => {
    s = await createPolarScenario()
    subId = newId("sub")
  })

  it("window starts when the trial ENDS: trial_end + 30 days", async () => {
    const trialEnd = daysFromNow(7)
    const res = await subCreated(
      s,
      buildSubscription({
        id: subId,
        trial_end: trialEnd.toISOString(),
        metadata: s.affiliateMetadata(),
      })
    )
    expect(res.status).toBe(200)
    expectCloseTo(
      (await expirationBySub(subId))!.expirationDate,
      addDays(trialEnd, 30)
    )
    expect(await invoicesBySub(subId)).toHaveLength(0) // nothing is paid during the trial
  })

  it("full trial flow: trial → first paid order counts, window stays anchored to the trial end", async () => {
    const trialEnd = daysFromNow(7)
    await subCreated(
      s,
      buildSubscription({
        id: subId,
        trial_end: trialEnd.toISOString(),
        metadata: s.affiliateMetadata(),
      })
    )
    const windowBefore = (await expirationBySub(subId))!.expirationDate

    // Polar's first paid order after a trial has billing_reason "subscription_cycle"
    const firstPaid = buildOrder({
      subscription_id: subId,
      billing_reason: "subscription_cycle",
      created_at: trialEnd.toISOString(),
      metadata: s.affiliateMetadata(),
    })
    await pay(s, firstPaid)

    const [inv] = await invoicesByTx(firstPaid.id)
    expect(inv.reason).toBe("subscription_create") // first invoice, even though it is a "cycle"
    expect(await referralsByOrg(s.orgId)).toHaveLength(1)
    expect((await expirationBySub(subId))!.expirationDate).toEqual(windowBefore)
  })

  it("a trial order with net 0 does not create an invoice", async () => {
    const order = buildOrder({
      subscription_id: subId,
      net_amount: 0,
      metadata: s.affiliateMetadata(),
    })
    await pay(s, order)
    expect(await invoicesByTx(order.id)).toHaveLength(0)
  })

  it("a paid order after trial_end + window is skipped", async () => {
    const trialEnd = daysFromNow(7)
    await subCreated(
      s,
      buildSubscription({
        id: subId,
        trial_end: trialEnd.toISOString(),
        metadata: s.affiliateMetadata(),
      })
    )
    const late = buildOrder({
      subscription_id: subId,
      created_at: addDays(trialEnd, 31).toISOString(),
      metadata: s.affiliateMetadata(),
    })
    await pay(s, late)
    expect(await invoicesByTx(late.id)).toHaveLength(0)
  })

  it("promo-attributed trial uses the promo's duration and remembers the promo", async () => {
    const promo = await createPromo(s.orgId, {
      externalId: "disc_trial",
      affiliateId: s.affiliate.id,
      durationValue: 2,
      durationUnit: "month",
    })
    const trialEnd = daysFromNow(14)
    await subCreated(
      s,
      buildSubscription({
        id: subId,
        trial_end: trialEnd.toISOString(),
        discount_id: "disc_trial",
      })
    )
    const exp = (await expirationBySub(subId))!
    expect(exp.promotionCodeId).toBe(promo.id)
    expectCloseTo(
      exp.expirationDate,
      new Date(new Date(trialEnd).setMonth(trialEnd.getMonth() + 2)),
      3 * 86_400_000
    )
  })

  it("redelivery of subscription.created updates the same row (no duplicate)", async () => {
    const sub = buildSubscription({
      id: subId,
      trial_end: daysFromNow(7).toISOString(),
      metadata: s.affiliateMetadata(),
    })
    await subCreated(s, sub)
    const longerTrialEnd = daysFromNow(10)
    const res = await subCreated(s, {
      ...sub,
      trial_end: longerTrialEnd.toISOString(),
    })
    expect(res.status).toBe(200)
    expectCloseTo(
      (await expirationBySub(subId))!.expirationDate,
      addDays(longerTrialEnd, 30)
    )
  })

  it.each([
    ["has no trial", { trial_end: null }],
    ["trial already ended", { trial_end: daysFromNow(-1).toISOString() }],
  ])("ignored when the subscription %s", async (_label, patch) => {
    const res = await subCreated(
      s,
      buildSubscription({
        id: subId,
        metadata: s.affiliateMetadata(),
        ...patch,
      })
    )
    expect(res.status).toBe(200)
    expect(await expirationBySub(subId)).toBeNull()
  })

  it("ignored when the trial has no affiliate attribution", async () => {
    await subCreated(
      s,
      buildSubscription({
        id: subId,
        trial_end: daysFromNow(7).toISOString(),
        metadata: {},
      })
    )
    expect(await expirationBySub(subId)).toBeNull()
  })
})
