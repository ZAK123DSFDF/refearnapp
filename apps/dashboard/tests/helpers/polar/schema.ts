/**
 * What Polar's API version 2026-10 guarantees in webhook payloads.
 * Transcribed from the OpenAPI "required" lists in the Polar docs (order.paid / order.created /
 * order.refunded / subscription.created / discount.*). When you change POLAR_API_VERSION, re-read the
 * docs and update this file first: the contract test then tells you which fixtures are out of date.
 */
export const SCHEMA_VERSION = "2026-10"

export const ENVELOPE_REQUIRED = ["type", "timestamp", "api_version", "data"]

export const ORDER_REQUIRED = [
  "id",
  "created_at",
  "modified_at",
  "status",
  "paid",
  "subtotal_amount",
  "discount_amount",
  "net_amount",
  "tax_amount",
  "total_amount",
  "applied_balance_amount",
  "due_amount",
  "refunded_amount",
  "refunded_tax_amount",
  "currency",
  "billing_reason",
  "billing_name",
  "billing_address",
  "invoice_number",
  "is_invoice_generated",
  "receipt_number",
  "units",
  "customer_id",
  "product_id",
  "discount_id",
  "subscription_id",
  "checkout_id",
  "metadata",
  "platform_fee_amount",
  "platform_fee_currency",
  "customer",
  "product",
  "discount",
  "subscription",
  "items",
  "description",
  "refundable_amount",
  "refundable_tax_amount",
]

// NOTE: `email` is NOT in this list: Polar may omit it or send null. The webhook falls back to <customerId>@polar.sh.
export const CUSTOMER_REQUIRED = [
  "id",
  "created_at",
  "modified_at",
  "metadata",
  "email_verified",
  "type",
  "name",
  "billing_name",
  "billing_address",
  "tax_id",
  "organization_id",
  "deleted_at",
  "first_user_event_at",
  "avatar_url",
]

export const ORDER_PRODUCT_REQUIRED = [
  "metadata",
  "id",
  "created_at",
  "modified_at",
  "trial_interval",
  "trial_interval_count",
  "name",
  "description",
  "visibility",
  "recurring_interval",
  "recurring_interval_count",
  "meter_interval",
  "meter_interval_count",
  "is_recurring",
  "is_archived",
  "organization_id",
]

export const ORDER_SUBSCRIPTION_REQUIRED = [
  "metadata",
  "created_at",
  "modified_at",
  "id",
  "amount",
  "currency",
  "recurring_interval",
  "recurring_interval_count",
  "status",
  "current_period_start",
  "current_period_end",
  "current_meter_period_start",
  "current_meter_period_end",
  "trial_start",
  "trial_end",
  "cancel_at_period_end",
  "canceled_at",
  "started_at",
  "ends_at",
  "ended_at",
  "pause_at_period_end",
  "paused_at",
  "resumes_at",
  "customer_id",
  "product_id",
  "discount_id",
  "checkout_id",
  "units",
  "customer_cancellation_reason",
  "customer_cancellation_comment",
]

export const ORDER_ITEM_REQUIRED = [
  "created_at",
  "modified_at",
  "id",
  "label",
  "amount",
  "tax_amount",
  "proration",
  "product_price_id",
  "start_timestamp",
  "end_timestamp",
]

const DISCOUNT_COMMON = [
  "duration",
  "type",
  "created_at",
  "modified_at",
  "id",
  "metadata",
  "name",
  "code",
  "starts_at",
  "ends_at",
  "max_redemptions",
  "max_redemptions_per_customer",
  "redemptions_count",
  "organization_id",
]
export const DISCOUNT_PERCENTAGE_REQUIRED = [...DISCOUNT_COMMON, "basis_points"]
export const DISCOUNT_FIXED_REQUIRED = [
  ...DISCOUNT_COMMON,
  "amount",
  "currency",
  "amounts",
]
export const DISCOUNT_REPEAT_EXTRA = ["duration_in_months"]
export const DISCOUNT_WEBHOOK_EXTRA = ["products"] // discount.* events add the products list

export const SUBSCRIPTION_REQUIRED = [
  "created_at",
  "modified_at",
  "id",
  "amount",
  "currency",
  "recurring_interval",
  "recurring_interval_count",
  "status",
  "current_period_start",
  "current_period_end",
  "current_meter_period_start",
  "current_meter_period_end",
  "trial_start",
  "trial_end",
  "cancel_at_period_end",
  "canceled_at",
  "started_at",
  "ends_at",
  "ended_at",
  "pause_at_period_end",
  "paused_at",
  "resumes_at",
  "customer_id",
  "product_id",
  "discount_id",
  "checkout_id",
  "units",
  "customer_cancellation_reason",
  "customer_cancellation_comment",
  "metadata",
  "customer",
  "product",
  "discount",
  "prices",
  "meters",
  "pending_update",
]

/** Which fields each webhook handler actually reads (see app/api/webhooks/polar/[orgId]/route.ts). */
export const READ_BY_ROUTE = {
  order: [
    "id",
    "net_amount",
    "customer_id",
    "customer",
    "subscription_id",
    "discount_id",
    "metadata",
    "created_at",
    "currency",
    "refunded_amount",
    "status",
    "paid",
    "subscription",
  ],
  orderCustomer: ["id"], // customer.email is read too, but it is optional (see CUSTOMER_REQUIRED)
  orderSubscription: ["metadata"],
  subscription: ["id", "trial_end", "metadata", "discount_id"],
  discountCommon: [
    "id",
    "code",
    "type",
    "ends_at",
    "max_redemptions",
    "redemptions_count",
  ],
}

// ───────────────────────── shape checks (pure functions: return a list of problems) ─────────────────────────
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const POLAR_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/

const missing = (obj: any, keys: string[], label: string) =>
  obj && typeof obj === "object"
    ? keys.filter((k) => !(k in obj)).map((k) => `${label}: missing "${k}"`)
    : [`${label}: not an object`]

const isNullOr = (v: any, pred: (x: any) => boolean) => v === null || pred(v)
const isInt = (v: any) => Number.isInteger(v)
const isUuid = (v: any) => typeof v === "string" && UUID.test(v)
const isTs = (v: any) => typeof v === "string" && POLAR_TS.test(v)

function discountProblems(d: any, label: string, webhook: boolean): string[] {
  if (d === null) return []
  const p: string[] = []
  const isPct = d?.type === "percentage"
  const isFixed = d?.type === "fixed"
  if (!isPct && !isFixed)
    return [`${label}: type must be "percentage" or "fixed"`]
  p.push(
    ...missing(
      d,
      isPct ? DISCOUNT_PERCENTAGE_REQUIRED : DISCOUNT_FIXED_REQUIRED,
      label
    )
  )
  if (d.duration === "repeating")
    p.push(...missing(d, DISCOUNT_REPEAT_EXTRA, label))
  if (webhook) p.push(...missing(d, DISCOUNT_WEBHOOK_EXTRA, label))
  if (!isUuid(d.id)) p.push(`${label}.id is not a uuid`)
  if (isPct && !isInt(d.basis_points))
    p.push(`${label}.basis_points must be an integer`)
  if (isFixed && (typeof d.amounts !== "object" || d.amounts === null))
    p.push(`${label}.amounts must be an object`)
  return p
}

export function orderProblems(o: any, label = "order"): string[] {
  const p = [...missing(o, ORDER_REQUIRED, label)]
  if (p.length && !o) return p
  p.push(...missing(o.customer, CUSTOMER_REQUIRED, `${label}.customer`))
  p.push(...missing(o.product, ORDER_PRODUCT_REQUIRED, `${label}.product`))
  if (o.subscription !== null)
    p.push(
      ...missing(
        o.subscription,
        ORDER_SUBSCRIPTION_REQUIRED,
        `${label}.subscription`
      )
    )
  ;(o.items ?? []).forEach((it: any, i: number) =>
    p.push(...missing(it, ORDER_ITEM_REQUIRED, `${label}.items[${i}]`))
  )
  p.push(...discountProblems(o.discount, `${label}.discount`, false))

  for (const k of [
    "subtotal_amount",
    "discount_amount",
    "net_amount",
    "tax_amount",
    "total_amount",
    "refunded_amount",
    "refunded_tax_amount",
  ])
    if (!isInt(o[k])) p.push(`${label}.${k} must be an integer (cents)`)
  if (typeof o.currency !== "string" || o.currency !== o.currency.toLowerCase())
    p.push(`${label}.currency must be lower-case, e.g. "usd"`)
  for (const k of ["id", "customer_id"])
    if (!isUuid(o[k])) p.push(`${label}.${k} is not a uuid`)
  for (const k of ["subscription_id", "discount_id"])
    if (!isNullOr(o.modified_at, isTs))
      p.push(`${label}.modified_at must be a Polar timestamp or null`)
  for (const k of ["created_at", "modified_at"])
    if (!isTs(o.created_at))
      p.push(
        `${label}.created_at is not a Polar timestamp (6 fractional digits)`
      )
  if (typeof o.metadata !== "object" || o.metadata === null)
    p.push(`${label}.metadata must be an object`)

  // internal consistency
  if (o.customer && o.customer.id !== o.customer_id)
    p.push(`${label}.customer.id differs from customer_id`)
  if ((o.subscription?.id ?? null) !== o.subscription_id)
    p.push(`${label}.subscription.id differs from subscription_id`)
  if ((o.discount?.id ?? null) !== o.discount_id)
    p.push(`${label}.discount.id differs from discount_id`)
  if (o.net_amount + o.tax_amount !== o.total_amount)
    p.push(`${label}: net_amount + tax_amount must equal total_amount`)
  return p
}

export function subscriptionProblems(s: any, label = "subscription"): string[] {
  const p = [...missing(s, SUBSCRIPTION_REQUIRED, label)]
  if (!s || typeof s !== "object") return p
  p.push(...missing(s.customer, CUSTOMER_REQUIRED, `${label}.customer`))
  if (!isUuid(s.id)) p.push(`${label}.id is not a uuid`)
  if (!isNullOr(s.trial_end, isTs))
    p.push(`${label}.trial_end must be a Polar timestamp or null`)
  if (typeof s.metadata !== "object" || s.metadata === null)
    p.push(`${label}.metadata must be an object`)
  if (s.customer && s.customer.id !== s.customer_id)
    p.push(`${label}.customer.id differs from customer_id`)
  return p
}

export const discountEventProblems = (d: any, label = "discount") =>
  discountProblems(d, label, true)

export function envelopeProblems(
  e: any,
  expectedType: string,
  apiVersion: string
): string[] {
  const p = [...missing(e, ENVELOPE_REQUIRED, "envelope")]
  if (e?.type !== expectedType)
    p.push(`envelope.type is "${e?.type}", expected "${expectedType}"`)
  if (e?.api_version !== apiVersion)
    p.push(
      `envelope.api_version is "${e?.api_version}", expected "${apiVersion}"`
    )
  if (!isTs(e?.timestamp)) p.push("envelope.timestamp is not a Polar timestamp")
  return p
}
