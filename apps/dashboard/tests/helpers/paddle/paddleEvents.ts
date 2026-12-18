import { randomBytes } from "node:crypto"
import { addDays } from "date-fns"

/** Paddle ids are a prefix + 26 lowercase alphanumerics. */
export const paddleId = (prefix: string) =>
  `${prefix}_${randomBytes(13).toString("hex")}`

const iso = (d: Date) => d.toISOString()

export function paddleEvent(
  eventType: string,
  data: unknown,
  o: { eventId?: string; occurredAt?: Date } = {}
) {
  return {
    event_id: o.eventId ?? paddleId("evt"),
    event_type: eventType,
    occurred_at: iso(o.occurredAt ?? new Date()),
    notification_id: paddleId("ntf"),
    data,
  }
}

/** Amounts are MINOR units (cents). `net` = after discount, before tax. */
export function buildTransaction(
  o: {
    id?: string
    customerId?: string
    subscriptionId?: string | null
    origin?: string
    currency?: string
    net?: number
    tax?: number
    discount?: number
    discountId?: string | null
    customData?: Record<string, unknown> | null
    billedAt?: Date
  } = {}
) {
  const net = o.net ?? 10000
  const tax = o.tax ?? 0
  const discount = o.discount ?? 0
  const billedAt = o.billedAt ?? new Date()
  const currency = o.currency ?? "USD"
  return {
    id: o.id ?? paddleId("txn"),
    status: "completed",
    customer_id: o.customerId ?? paddleId("ctm"),
    address_id: paddleId("add"),
    business_id: null,
    custom_data: o.customData ?? null,
    currency_code: currency,
    origin: o.origin ?? "web",
    subscription_id: o.subscriptionId ?? null,
    invoice_id: paddleId("inv"),
    invoice_number: "100-00001",
    collection_mode: "automatic",
    discount_id: o.discountId ?? null,
    billing_details: null,
    billing_period: null,
    items: [],
    details: {
      tax_rates_used: [],
      totals: {
        subtotal: String(net + discount),
        discount: String(discount),
        tax: String(tax),
        total: String(net + tax),
        credit: "0",
        credit_to_balance: "0",
        balance: "0",
        grand_total: String(net + tax),
        grand_total_tax: String(tax),
        fee: "0",
        earnings: "0",
        currency_code: currency,
      },
      line_items: [],
    },
    payments: [],
    checkout: null,
    created_at: iso(billedAt),
    updated_at: iso(billedAt),
    billed_at: iso(billedAt),
    revised_at: null,
  }
}

export function buildSubscription(
  o: {
    id?: string
    customerId?: string
    /** set => a trialing subscription that ends then */
    trialEnd?: Date | null
    status?: "trialing" | "active"
    discountId?: string | null
    customData?: Record<string, unknown> | null
  } = {}
) {
  const now = new Date()
  const trialEnd = o.trialEnd ?? null
  return {
    id: o.id ?? paddleId("sub"),
    status: o.status ?? (trialEnd ? "trialing" : "active"),
    customer_id: o.customerId ?? paddleId("ctm"),
    address_id: paddleId("add"),
    business_id: null,
    currency_code: "USD",
    created_at: iso(now),
    updated_at: iso(now),
    started_at: iso(now),
    first_billed_at: trialEnd ? null : iso(now),
    next_billed_at: iso(trialEnd ?? addDays(now, 30)),
    paused_at: null,
    canceled_at: null,
    discount: o.discountId
      ? {
          id: o.discountId,
          starts_at: iso(now),
          ends_at: null,
          type: "recurring",
        }
      : null,
    collection_mode: "automatic",
    billing_details: null,
    current_billing_period: null,
    billing_cycle: { interval: "month", frequency: 1 },
    scheduled_change: null,
    items: [
      {
        status: trialEnd ? "trialing" : "active",
        quantity: 1,
        recurring: true,
        trial_dates: trialEnd
          ? { starts_at: iso(now), ends_at: iso(trialEnd) }
          : null,
        next_billed_at: iso(trialEnd ?? addDays(now, 30)),
      },
    ],
    consent_requirements: [],
    custom_data: o.customData ?? null,
    import_meta: null,
    transaction_id: paddleId("txn"),
  }
}

/** `subtotal` = refunded amount before tax, in minor units. */
export function buildAdjustment(o: {
  transactionId: string
  id?: string
  subtotal: number
  tax?: number
  action?: "refund" | "chargeback" | "credit"
  type?: "full" | "partial"
  status?: "pending_approval" | "approved" | "rejected" | "reversed"
  currency?: string
  subscriptionId?: string | null
}) {
  const tax = o.tax ?? 0
  const currency = o.currency ?? "USD"
  const now = new Date()
  return {
    id: o.id ?? paddleId("adj"),
    action: o.action ?? "refund",
    type: o.type ?? "partial",
    transaction_id: o.transactionId,
    subscription_id: o.subscriptionId ?? null,
    customer_id: paddleId("ctm"),
    reason: "error",
    credit_applied_to_balance: null,
    currency_code: currency,
    status: o.status ?? "approved",
    items: [],
    totals: {
      subtotal: String(o.subtotal),
      tax: String(tax),
      total: String(o.subtotal + tax),
      fee: "0",
      earnings: "0",
      currency_code: currency,
    },
    payout_totals: null,
    tax_rates_used: null,
    created_at: iso(now),
    updated_at: iso(now),
  }
}

export function buildDiscount(
  o: {
    id?: string
    code?: string | null
    type?: "percentage" | "flat" | "flat_per_seat"
    amount?: string
    currency?: string | null
    status?: "active" | "archived"
    enabledForCheckout?: boolean
    mode?: "standard" | "custom"
    expiresAt?: Date | null
  } = {}
) {
  const now = new Date()
  return {
    id: o.id ?? paddleId("dsc"),
    description: "Test discount",
    code: o.code === undefined ? "BF10OFF" : o.code,
    type: o.type ?? "percentage",
    amount: o.amount ?? "10",
    currency_code: o.currency ?? null,
    mode: o.mode ?? "standard",
    status: o.status ?? "active",
    discount_group_id: null,
    recur: false,
    maximum_recurring_intervals: null,
    usage_limit: null,
    restrict_to: [],
    enabled_for_checkout: o.enabledForCheckout ?? true,
    expires_at: o.expiresAt ? iso(o.expiresAt) : null,
    created_at: iso(now),
    updated_at: iso(now),
    custom_data: null,
    import_meta: null,
  }
}
