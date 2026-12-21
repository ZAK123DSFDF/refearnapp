// Shared by the server routes and the dashboard UI. No server-only imports here.

export const PADDLE_API_VERSION = 1

// Events the notification destination subscribes to. Editing this only affects NEW connections.
export const PADDLE_WEBHOOK_EVENTS = [
  "transaction.completed",
  "subscription.created",
  "subscription.trialing",
  "adjustment.created",
  "adjustment.updated",
  "discount.created",
  "discount.updated",
  "discount.imported",
] as const

// Permissions the user must tick when creating the Paddle API key.
export const PADDLE_REQUIRED_PERMISSIONS = [
  "Notification settings (Read & Write)",
  "Discounts (Read)",
] as const
