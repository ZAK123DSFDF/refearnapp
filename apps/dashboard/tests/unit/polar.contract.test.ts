import { describe, it, expect } from "vitest"
import {
  POLAR_API_VERSION,
  POLAR_WEBHOOK_EVENTS,
} from "@/util/integration/polar/constants"
import { fixtureEvent, listFixtureNames } from "../helpers/polar/fixtures"
import {
  buildDiscount,
  buildOrder,
  buildSubscription,
  freshEvent,
  refundEventFor,
} from "../helpers/polar/polarEvents"
import {
  CUSTOMER_REQUIRED,
  ORDER_REQUIRED,
  ORDER_SUBSCRIPTION_REQUIRED,
  READ_BY_ROUTE,
  SCHEMA_VERSION,
  SUBSCRIPTION_REQUIRED,
  discountEventProblems,
  envelopeProblems,
  orderProblems,
  subscriptionProblems,
} from "../helpers/polar/schema"

const names = listFixtureNames()
const eventTypeOf = (name: string) => name.split(".").slice(0, 2).join(".")

describe("polar contract: version", () => {
  it("the schema notes in tests/helpers/polar/schema.ts are for the API version the app pins", () => {
    // Bumped POLAR_API_VERSION? Re-read the Polar docs, update schema.ts + the fixtures, then change SCHEMA_VERSION.
    expect(SCHEMA_VERSION).toBe(POLAR_API_VERSION)
  })

  it.each(POLAR_WEBHOOK_EVENTS)(
    "there is at least one fixture for the subscribed event %s",
    (event) => {
      expect(names.some((n) => eventTypeOf(n) === event)).toBe(true)
    }
  )

  it("every fixture is for an event the app subscribes to", () => {
    const subscribed: readonly string[] = POLAR_WEBHOOK_EVENTS
    expect(names.filter((n) => !subscribed.includes(eventTypeOf(n)))).toEqual(
      []
    )
  })
})

describe("polar contract: fixtures match the schema", () => {
  it.each(names)("%s", (name) => {
    const ev = fixtureEvent(name)
    const problems = [
      ...envelopeProblems(ev, eventTypeOf(name), POLAR_API_VERSION),
    ]
    if (ev.type.startsWith("order.")) problems.push(...orderProblems(ev.data))
    else if (ev.type.startsWith("subscription."))
      problems.push(...subscriptionProblems(ev.data))
    else if (ev.type.startsWith("discount."))
      problems.push(...discountEventProblems(ev.data))
    expect(problems).toEqual([])
  })
})

describe("polar contract: the test builders stay faithful to the schema", () => {
  const cases: [string, () => any, (d: any) => string[]][] = [
    ["buildOrder()", () => buildOrder(), orderProblems],
    [
      "buildOrder({ subscription_id })",
      () => buildOrder({ subscription_id: "sub-1" }),
      orderProblems,
    ],
    [
      "buildOrder({ discount_id })",
      () => buildOrder({ discount_id: "disc-1" }),
      orderProblems,
    ],
    [
      "buildOrder({ net_amount: 5000 })",
      () => buildOrder({ net_amount: 5000 }),
      orderProblems,
    ],
    [
      "refundEventFor(order).data",
      () => refundEventFor(buildOrder(), 2500).data,
      orderProblems,
    ],
    ["buildSubscription()", () => buildSubscription(), subscriptionProblems],
    [
      "buildSubscription({ trial_end })",
      () => buildSubscription({ trial_end: new Date().toISOString() }),
      subscriptionProblems,
    ],
    ["buildDiscount()", () => buildDiscount(), discountEventProblems],
  ]
  // builders accept ids like "sub-1" for readability; the id checks only apply to uuids we generate
  const ignoreUuidOverrides = (problems: string[]) =>
    problems.filter(
      (p) =>
        !/subscription_id|discount_id|\.id is not a uuid|\.id differs/.test(p)
    )
  it.each(cases)("%s", (_label, make, check) => {
    expect(ignoreUuidOverrides(check(make()))).toEqual([])
  })

  it("freshEvent keeps every id consistent and unique per call", () => {
    for (const name of names.filter((n) => n.startsWith("order."))) {
      const a = freshEvent(name)
      const b = freshEvent(name)
      expect(orderProblems(a.data)).toEqual([])
      expect(a.data.id).not.toBe(b.data.id)
      expect(a.data.customer_id).not.toBe(b.data.customer_id)
    }
  })
})

describe("polar contract: what the webhook route reads is guaranteed by Polar", () => {
  it("order fields", () =>
    expect(
      READ_BY_ROUTE.order.filter((f) => !ORDER_REQUIRED.includes(f))
    ).toEqual([]))
  it("order.customer fields", () =>
    expect(
      READ_BY_ROUTE.orderCustomer.filter((f) => !CUSTOMER_REQUIRED.includes(f))
    ).toEqual([]))
  it("order.subscription fields", () =>
    expect(
      READ_BY_ROUTE.orderSubscription.filter(
        (f) => !ORDER_SUBSCRIPTION_REQUIRED.includes(f)
      )
    ).toEqual([]))
  it("subscription fields", () =>
    expect(
      READ_BY_ROUTE.subscription.filter(
        (f) => !SUBSCRIPTION_REQUIRED.includes(f)
      )
    ).toEqual([]))

  it("customer.email is NOT guaranteed, so the <customerId>@polar.sh fallback must keep working", () => {
    expect(CUSTOMER_REQUIRED).not.toContain("email")
  })
})
