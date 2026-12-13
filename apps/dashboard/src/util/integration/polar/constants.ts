// Shared by the server routes and the dashboard UI. No server-only imports here.

// Pin the payload version so Polar API changes never silently break the webhook handler.
// The handler reads the raw snake_case JSON of this version.
export const POLAR_API_VERSION = "2026-10"

// Events the webhook endpoint subscribes to. Editing this only affects NEW connections.
export const POLAR_WEBHOOK_EVENTS = [
  "order.paid",
  "order.created",
  "order.refunded",
  "subscription.created",
  "discount.created",
  "discount.updated",
  "discount.deleted",
] as const

// Scopes the user must tick when creating the Organization Access Token.
export const POLAR_REQUIRED_SCOPES = [
  "webhooks:read",
  "webhooks:write",
  "orders:read",
  "subscriptions:read",
  "customers:read",
  "discounts:read",
] as const
