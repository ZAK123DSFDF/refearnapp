import "server-only"
import { AppError } from "@/lib/exceptions"
import {
  PADDLE_API_VERSION,
  PADDLE_WEBHOOK_EVENTS,
} from "@/util/integration/paddle/constants"

// Set PADDLE_API_URL=https://sandbox-api.paddle.com to test against Paddle Sandbox.
// Sandbox and live API keys are separate and do not work across environments.
const PADDLE_API_URL = (
  process.env.PADDLE_API_URL ||
  (process.env.NODE_ENV === "production"
    ? "https://api.paddle.com"
    : "https://sandbox-api.paddle.com")
).replace(/\/+$/, "")

const isProdApi = PADDLE_API_URL === "https://api.paddle.com"

export type PaddleResult<T = any> = {
  ok: boolean
  status: number
  data: T | null
  message: string | null
}

function extractMessage(data: any): string | null {
  const err = data?.error
  if (!err) return null
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors
      .map((e: any) =>
        e.field ? `${e.field}: ${e.message}` : String(e.message ?? "")
      )
      .filter(Boolean)
      .join("; ")
  }
  if (typeof err.detail === "string") return err.detail
  return null
}

export async function paddleFetch<T = any>(
  apiKey: string,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<PaddleResult<T>> {
  let res: Response
  try {
    res = await fetch(`${PADDLE_API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Paddle-Version": String(PADDLE_API_VERSION),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    })
  } catch {
    throw new AppError({
      error: "PADDLE_UNREACHABLE",
      toast: "Could not reach Paddle. Please try again.",
      status: 502,
    })
  }

  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // non-JSON body (e.g. 204)
  }

  return {
    ok: res.ok,
    status: res.status,
    data,
    message: res.ok ? null : extractMessage(data),
  }
}

const READ_PERMISSION_PROBES: { permission: string; path: string }[] = [
  {
    permission: "Notification settings (Read)",
    path: "/notification-settings?per_page=1",
  },
  {
    permission: "Discounts (Read)",
    path: "/discounts?per_page=1",
  },
]

/** Throws a user-friendly AppError if the API key is invalid or missing read permissions. */
export async function assertPaddleApiKey(apiKey: string) {
  if (isProdApi && apiKey.startsWith("pdl_sdbx_")) {
    throw new AppError({
      error: "SANDBOX_KEY_IN_PROD",
      toast:
        "This is a Paddle Sandbox API key. Please use a Live API key in production.",
      status: 400,
    })
  }
  if (!isProdApi && apiKey.startsWith("pdl_live_")) {
    throw new AppError({
      error: "LIVE_KEY_IN_SANDBOX",
      toast:
        "This is a Paddle Live API key. In development, please use a Paddle Sandbox API key.",
      status: 400,
    })
  }

  const results = await Promise.all(
    READ_PERMISSION_PROBES.map(async (p) => ({
      permission: p.permission,
      res: await paddleFetch(apiKey, p.path),
    }))
  )

  if (results.some((r) => r.res.status === 401)) {
    throw new AppError({
      error: "INVALID_PADDLE_API_KEY",
      toast: isProdApi
        ? "This API key is invalid or expired. Make sure it is a Live API key, not a Sandbox one."
        : "This API key is invalid or expired. In development, use a Paddle Sandbox API key.",
      status: 400,
    })
  }

  const forbidden = results.filter((r) => r.res.status === 403)
  if (forbidden.length > 0) {
    throw new AppError({
      error: "MISSING_PADDLE_PERMISSIONS",
      toast: `Your API key is missing these permissions: ${forbidden
        .map((f) => f.permission)
        .join(", ")}`,
      status: 400,
    })
  }

  if (results.some((r) => !r.res.ok)) {
    throw new AppError({
      error: "PADDLE_ERROR",
      toast: "Paddle returned an unexpected error. Please try again.",
      status: 502,
    })
  }
}

export async function createPaddleNotificationSetting(
  apiKey: string,
  url: string
): Promise<{ id: string; secret: string }> {
  const res = await paddleFetch(apiKey, "/notification-settings", {
    method: "POST",
    body: {
      description: "RefearnApp",
      destination: url,
      subscribed_events: [...PADDLE_WEBHOOK_EVENTS],
      type: "url",
      active: true,
      api_version: PADDLE_API_VERSION,
      traffic_source: "platform",
    },
  })

  if (res.status === 401 || res.status === 403) {
    throw new AppError({
      error: "MISSING_PADDLE_PERMISSIONS",
      toast:
        "Your API key is missing the Notification settings (Write) permission",
      status: 400,
    })
  }

  const created = res.data?.data
  if (!res.ok || !created?.id || !created?.endpoint_secret_key) {
    throw new AppError({
      error: "PADDLE_WEBHOOK_CREATE_FAILED",
      toast: res.message
        ? `Paddle rejected the webhook: ${res.message}`
        : "Could not create the notification destination in Paddle",
      status: res.status === 400 || res.status === 422 ? 400 : 502,
    })
  }

  return {
    id: created.id,
    secret: created.endpoint_secret_key,
  }
}

/** Returns the HTTP status. 404 means it was already gone. */
export async function deletePaddleNotificationSetting(
  apiKey: string,
  endpointId: string
): Promise<number> {
  const res = await paddleFetch(
    apiKey,
    `/notification-settings/${endpointId}`,
    { method: "DELETE" }
  )

  // Fallback to deactivating if DELETE is ever disallowed
  if (res.status === 405) {
    const patchRes = await paddleFetch(
      apiKey,
      `/notification-settings/${endpointId}`,
      { method: "PATCH", body: { active: false } }
    )
    return patchRes.status
  }

  return res.status
}
