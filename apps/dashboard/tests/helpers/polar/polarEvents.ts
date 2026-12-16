import { randomUUID } from "node:crypto"
import { POLAR_API_VERSION } from "@/util/integration/polar/constants"
import { fixtureData, fixtureEvent, microNow } from "./fixtures"

/**
 * Builders for Polar webhook payloads.
 *
 * Every builder now STARTS FROM A FIXTURE in tests/fixtures/polar (a complete payload of the pinned API
 * version) and then applies the overrides a test passes in. The exported names and the way tests call them
 * are unchanged, so existing tests keep working; they just run on payloads shaped like Polar's real ones
 * (UUID ids, full nested customer/product/subscription/discount objects, 6-digit timestamps, tax on top of net).
 */
type Obj = Record<string, any>
const has = (o: Obj, k: string) => Object.prototype.hasOwnProperty.call(o, k)
const rid = (p: string) => `${p}_${randomUUID().replace(/-/g, "").slice(0, 12)}`
const TAX_RATE = 0.08 // the fixtures put 8% tax on top of the net amount, to prove it never reaches the commission

/** Polar sends 6 fractional digits (…:00.000000Z). JS's toISOString() gives 3, so tests that pass it get converted. */
const toMicro = (v: unknown) =>
  typeof v === "string" && /\.\d{3}Z$/.test(v) ? v.replace("Z", "000Z") : v
const microFields = (o: Obj, keys: string[]) => {
  for (const k of keys) if (k in o) o[k] = toMicro(o[k])
  return o
}

/** A Polar Order. Amounts are in minor units (cents). Starts from the "order.paid.one-time" fixture. */
export function buildOrder(overrides: Obj = {}) {
  const order: Obj = fixtureData("order.paid.one-time")
  const now = microNow()
  const customerId = randomUUID()
  Object.assign(order, {
    id: randomUUID(),
    checkout_id: randomUUID(),
    customer_id: customerId,
    created_at: now,
    modified_at: now,
  })
  order.customer.id = customerId

  // giving a subscription_id turns it into a subscription order (unless the test supplies the object itself)
  if (
    typeof overrides.subscription_id === "string" &&
    !has(overrides, "subscription")
  ) {
    const fx = fixtureData("order.paid.subscription-create")
    order.subscription = {
      ...fx.subscription,
      id: overrides.subscription_id,
      customer_id: customerId,
      metadata: {},
    }
    order.product = fx.product
    order.product_id = fx.product_id
    order.billing_reason = "subscription_create"
  }
  // giving a discount_id attaches a discount object with the same id
  if (
    typeof overrides.discount_id === "string" &&
    !has(overrides, "discount")
  ) {
    order.discount = {
      ...fixtureData("order.paid.discount").discount,
      id: overrides.discount_id,
    }
  }

  Object.assign(order, overrides)
  microFields(order, ["created_at", "modified_at"])

  // a test that only sets net_amount still gets coherent money fields
  const moneyOverridden = [
    "subtotal_amount",
    "tax_amount",
    "total_amount",
  ].some((k) => has(overrides, k))
  if (typeof overrides.net_amount === "number" && !moneyOverridden) {
    const net = overrides.net_amount
    const tax = Math.round(net * TAX_RATE)
    Object.assign(order, {
      subtotal_amount: net + (order.discount_amount ?? 0),
      tax_amount: tax,
      total_amount: net + tax,
      refundable_amount: net - (order.refunded_amount ?? 0),
      refundable_tax_amount: tax,
    })
    if (order.items?.[0])
      Object.assign(order.items[0], {
        amount: order.subtotal_amount,
        tax_amount: tax,
      })
  }
  return order
}

/** A Polar Subscription. By default: active, no trial. Pass trial_end to get a trialing subscription. */
export function buildSubscription(overrides: Obj = {}) {
  const sub: Obj = fixtureData("subscription.created.trial")
  const now = microNow()
  const customerId = randomUUID()
  Object.assign(sub, {
    id: randomUUID(),
    checkout_id: randomUUID(),
    customer_id: customerId,
    created_at: now,
    modified_at: now,
    status: "active",
    trial_start: null,
    trial_end: null,
    started_at: now,
  })
  sub.customer.id = customerId

  if (typeof overrides.trial_end === "string") {
    sub.status = "trialing"
    sub.trial_start = now
    sub.started_at = null
  }
  if (
    typeof overrides.discount_id === "string" &&
    !has(overrides, "discount")
  ) {
    sub.discount = {
      ...fixtureData("order.paid.discount").discount,
      id: overrides.discount_id,
    }
  }
  Object.assign(sub, overrides)
  return microFields(sub, [
    "created_at",
    "modified_at",
    "trial_start",
    "trial_end",
    "started_at",
    "ends_at",
    "ended_at",
  ])
}

/** A Polar Discount (webhook payload). Starts from "discount.created.percentage": 10% off, once. */
export function buildDiscount(overrides: Obj = {}) {
  const d: Obj = fixtureData("discount.created.percentage")
  Object.assign(d, { id: randomUUID(), code: `SAVE_${rid("c").toUpperCase()}` })
  Object.assign(d, overrides)
  return microFields(d, ["created_at", "modified_at", "starts_at", "ends_at"])
}

// ─────────────────────────────── the webhook envelope ───────────────────────────────
/** { type, timestamp, api_version, data }: the full body Polar posts. */
export const polarEvent = <T>(type: string, data: T) => ({
  type,
  timestamp: microNow(),
  api_version: POLAR_API_VERSION,
  data,
})
export const orderPaid = <T>(o: T) => polarEvent("order.paid", o)
export const orderCreated = <T>(o: T) => polarEvent("order.created", o)
export const orderRefunded = <T>(o: T) => polarEvent("order.refunded", o)
export const subscriptionCreated = <T>(s: T) =>
  polarEvent("subscription.created", s)
export const discountCreated = <T>(d: T) => polarEvent("discount.created", d)
export const discountUpdated = <T>(d: T) => polarEvent("discount.updated", d)
export const discountDeleted = <T>(d: T) => polarEvent("discount.deleted", d)

export const daysFromNow = (n: number) => new Date(Date.now() + n * 86_400_000)

// ─────────────────────────────── whole fixtures, ready to send ───────────────────────────────
/**
 * A complete fixture event with FRESH ids (so every test gets its own order/customer/subscription/discount),
 * keeping all ids consistent with each other. `dataOverrides` are applied on top of `data`.
 *   freshEvent("order.paid.subscription-create", { metadata: s.affiliateMetadata() })
 */
export function freshEvent(name: string, dataOverrides: Obj = {}) {
  const ev = fixtureEvent(name)
  const d: Obj = ev.data
  const now = microNow()
  ev.timestamp = now

  if (ev.type.startsWith("order.")) {
    const customerId = randomUUID()
    Object.assign(d, {
      id: randomUUID(),
      checkout_id: randomUUID(),
      customer_id: customerId,
      created_at: now,
    })
    d.customer.id = customerId
    if (d.subscription) {
      d.subscription_id = d.subscription.id = randomUUID()
      d.subscription.customer_id = customerId
    }
    if (d.discount) d.discount_id = d.discount.id = randomUUID()
  } else if (ev.type.startsWith("subscription.")) {
    const customerId = randomUUID()
    Object.assign(d, {
      id: randomUUID(),
      checkout_id: randomUUID(),
      customer_id: customerId,
      created_at: now,
    })
    d.customer.id = customerId
    if (d.trial_end) {
      // keep a trial in the future no matter when the fixture was written
      d.trial_start = now
      d.trial_end = microNow(daysFromNow(7))
    }
  } else if (ev.type.startsWith("discount.")) {
    d.id = randomUUID()
  }
  Object.assign(d, dataOverrides)
  return ev
}

/**
 * An order.refunded event for an order you already sent: same ids, metadata and amounts, with
 * `refundedCents` refunded in total (Polar's refunded_amount is cumulative). Status follows Polar's enum.
 */
export function refundEventFor(order: Obj, refundedCents: number) {
  const data = structuredClone(order)
  const net = data.net_amount
  return orderRefunded(
    Object.assign(data, {
      status: refundedCents >= net ? "refunded" : "partially_refunded",
      refunded_amount: refundedCents,
      refunded_tax_amount: Math.round(refundedCents * TAX_RATE),
      refundable_amount: Math.max(0, net - refundedCents),
      modified_at: microNow(),
    })
  )
}
