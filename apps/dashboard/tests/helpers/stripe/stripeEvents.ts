import { randomUUID } from "node:crypto"

type Obj = Record<string, any>
const rid = (p: string) => `${p}_${randomUUID().replace(/-/g, "").slice(0, 14)}`
const nowSec = () => Math.floor(Date.now() / 1000)

/** The event envelope. Every call gets a new event id, like Stripe. Re-send the SAME object to simulate a retry. */
export function stripeEvent(type: string, object: Obj, extra: Obj = {}) {
  return {
    id: rid("evt"),
    object: "event",
    api_version: "2025-08-27.basil",
    created: nowSec(),
    livemode: false,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    type,
    data: { object },
    ...extra,
  }
}

/** One-time payment Checkout Session ($100 by default). */
export function buildCheckoutSession(o: Obj = {}) {
  return {
    id: rid("cs_test"),
    object: "checkout.session",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    amount_subtotal: 10000,
    amount_total: 10000,
    currency: "usd",
    customer: rid("cus"),
    customer_details: { email: "buyer@example.com" },
    payment_intent: rid("pi") as string | null,
    subscription: null as string | null,
    discounts: [] as any[],
    metadata: {} as Record<string, any>,
    created: nowSec(),
    livemode: false,
    ...o,
  }
}

export function buildSubscriptionSession(o: Obj = {}) {
  const subscription = (o.subscription as string | undefined) ?? rid("sub")
  return {
    ...buildCheckoutSession({
      mode: "subscription",
      payment_intent: null,
      ...o,
    }),
    subscription,
  }
}

/** A subscription invoice. Pass `subscription` (an id) to attach it to a subscription. */
export function buildInvoice(o: Obj = {}) {
  const { subscription, ...rest } = o
  return {
    id: rid("in"),
    object: "invoice",
    billing_reason: "subscription_cycle",
    created: nowSec(),
    currency: "usd",
    customer: rid("cus"),
    status: "paid",
    subtotal: 10000,
    total: 10000,
    total_excluding_tax: 10000,
    parent: {
      type: "subscription_details",
      subscription_details: {
        subscription: subscription ?? rid("sub"),
        metadata: {},
      },
    },
    ...rest,
  }
}

export function buildCharge(o: Obj = {}) {
  return {
    id: rid("ch"),
    object: "charge",
    amount: 10000,
    amount_captured: 10000,
    amount_refunded: 0,
    currency: "usd",
    customer: rid("cus"),
    payment_intent: rid("pi"),
    paid: true,
    refunded: false,
    status: "succeeded",
    created: nowSec(),
    livemode: false,
    metadata: {},
    ...o,
  }
}
