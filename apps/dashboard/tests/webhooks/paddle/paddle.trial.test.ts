import { describe, it, expect, beforeEach, vi } from "vitest"
import { addDays } from "date-fns"
import { sendEmail } from "@/lib/sendEmail"
import {
  createPaddleScenario,
  newId,
  type PaddleScenario,
} from "../../helpers/factories"
import {
  buildSubscription,
  buildTransaction,
  paddleEvent,
} from "../../helpers/paddle/paddleEvents"
import { sendPaddleEvent } from "../../helpers/paddle/sendPaddle"
import {
  expectCloseTo,
  expirationBySub,
  invoicesBySub,
  invoicesByTx,
  referralsByOrg,
} from "../../helpers/queries"

const send = (s: PaddleScenario, event: unknown) =>
  sendPaddleEvent(s.orgId, event, { secret: s.secret })
const emails = () => vi.mocked(sendEmail).mock.calls.map(([m]) => m)

describe("paddle trials", () => {
  let s: PaddleScenario
  let sub: string
  let customer: string
  let trialEnd: Date
  beforeEach(async () => {
    s = await createPaddleScenario()
    sub = newId("sub")
    customer = newId("ctm")
    trialEnd = addDays(new Date(), 7)
  })

  const startTrial = async (withSubscriptionCustomData = true) => {
    // 1. the free checkout transaction
    await send(
      s,
      paddleEvent(
        "transaction.completed",
        buildTransaction({
          net: 0,
          customerId: customer,
          subscriptionId: sub,
          customData: s.customData(),
        })
      )
    )
    // 2. the trialing subscription
    await send(
      s,
      paddleEvent(
        "subscription.created",
        buildSubscription({
          id: sub,
          customerId: customer,
          trialEnd,
          customData: withSubscriptionCustomData ? s.customData() : null,
        })
      )
    )
  }

  it("trial start: trial_start invoice, referral converted, no email, window = trial end + 30 days", async () => {
    await startTrial()

    const invoices = await invoicesBySub(sub, "paddle")
    expect(invoices).toHaveLength(1)
    expect(invoices[0]).toMatchObject({
      reason: "trial_start",
      amount: "0.00",
      commission: "0.00",
      affiliateLinkId: s.link.id,
    })
    const refs = await referralsByOrg(s.orgId)
    expect(refs).toHaveLength(1)
    expect(refs[0].convertedAt).not.toBeNull()
    expect(emails()).toHaveLength(0)

    expectCloseTo((await expirationBySub(sub))!.expirationDate, addDays(trialEnd, 30))
  })

  it("the first paid renewal AFTER the trial earns commission (the old route skipped it)", async () => {
    await startTrial()

    const renewal = buildTransaction({
      net: 10000,
      customerId: customer,
      subscriptionId: sub,
      origin: "subscription_recurring",
      billedAt: trialEnd,
      // renewals may not carry custom_data: attribution comes from the trial_start invoice
    })
    const res = await send(s, paddleEvent("transaction.completed", renewal))
    expect(res.status).toBe(200)

    const [inv] = await invoicesByTx(renewal.id, "paddle")
    expect(inv).toMatchObject({
      reason: "subscription_create",
      commission: "50.00",
      affiliateLinkId: s.link.id,
    })
    expect(await referralsByOrg(s.orgId)).toHaveLength(1) // converted once, at trial start
    expect(emails()).toHaveLength(2)
  })

  it("a renewal after the commission window (trial + 30 days) earns nothing", async () => {
    await startTrial()
    const late = buildTransaction({
      net: 10000,
      customerId: customer,
      subscriptionId: sub,
      origin: "subscription_recurring",
      billedAt: addDays(trialEnd, 31),
    })
    await send(s, paddleEvent("transaction.completed", late))
    expect(await invoicesByTx(late.id, "paddle")).toHaveLength(0)
  })

  it("redelivering subscription.trialing (new event id) does not move the window", async () => {
    await startTrial()
    const before = (await expirationBySub(sub))!.expirationDate

    await send(
      s,
      paddleEvent(
        "subscription.trialing",
        buildSubscription({
          id: sub,
          customerId: customer,
          trialEnd,
          customData: s.customData(),
        })
      )
    )
    expect((await expirationBySub(sub))!.expirationDate).toEqual(before)
  })

  it("subscription event without custom_data still gets its window via the trial_start invoice", async () => {
    await startTrial(false)
    expectCloseTo((await expirationBySub(sub))!.expirationDate, addDays(trialEnd, 30))
  })

  it("a non-trial subscription.created does not create a window", async () => {
    await send(
      s,
      paddleEvent(
        "subscription.created",
        buildSubscription({ id: sub, customData: s.customData() })
      )
    )
    expect(await expirationBySub(sub)).toBeNull()
  })

  it("a trial of an unattributed customer creates nothing", async () => {
    await send(
      s,
      paddleEvent("subscription.created", buildSubscription({ id: sub, trialEnd }))
    )
    expect(await expirationBySub(sub)).toBeNull()
  })
})
