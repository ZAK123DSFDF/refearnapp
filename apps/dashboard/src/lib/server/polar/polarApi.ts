import "server-only"
import { AppError } from "@/lib/exceptions"
import {
  POLAR_API_VERSION,
  POLAR_WEBHOOK_EVENTS,
} from "@/util/integration/polar/constants"

// Set POLAR_API_URL=https://sandbox-api.polar.sh to test against Polar Sandbox.
// Sandbox and production tokens are separate and do not work across environments.
const POLAR_API_URL =
  process.env.NODE_ENV === "production"
    ? "https://api.polar.sh"
    : "https://sandbox-api.polar.sh"

export type PolarResult<T = any> = {
  ok: boolean
  status: number
  data: T | null
  message: string | null
}

function extractMessage(data: any): string | null {
  const detail = data?.detail
  if (typeof detail === "string") return detail
  if (Array.isArray(detail)) {
    return detail
      .map((e) => `${(e.loc ?? []).slice(1).join(".")}: ${e.msg}`)
      .join("; ")
  }
  return null
}

export async function polarFetch<T = any>(
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<PolarResult<T>> {
  let res: Response
  try {
    res = await fetch(`${POLAR_API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    })
  } catch {
    throw new AppError({
      error: "POLAR_UNREACHABLE",
      toast: "Could not reach Polar. Please try again.",
      status: 502,
    })
  }

  const text = await res.text()
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    // non-JSON body (e.g. 204) - ignore
  }

  return {
    ok: res.ok,
    status: res.status,
    data,
    message: res.ok ? null : extractMessage(data),
  }
}

// Read scopes can be probed with a cheap list call. webhooks:write is verified
// by the endpoint creation itself.
const READ_SCOPE_PROBES: { scope: string; path: string }[] = [
  { scope: "webhooks:read", path: "/v1/webhooks/endpoints?limit=1" },
  { scope: "orders:read", path: "/v1/orders/?limit=1" },
  { scope: "subscriptions:read", path: "/v1/subscriptions/?limit=1" },
  { scope: "customers:read", path: "/v1/customers/?limit=1" },
  { scope: "discounts:read", path: "/v1/discounts/?limit=1" },
]

/** Throws a user-friendly AppError if the token is invalid or lacks read scopes. */
export async function assertPolarToken(token: string) {
  const results = await Promise.all(
    READ_SCOPE_PROBES.map(async (p) => ({
      scope: p.scope,
      res: await polarFetch(token, p.path),
    }))
  )

  const denied = results.filter(
    (r) => r.res.status === 401 || r.res.status === 403
  )

  if (denied.length === results.length) {
     throw new AppError({
       error: "INVALID_POLAR_TOKEN",
       toast:
         process.env.NODE_ENV === "production"
           ? "This access token is invalid or expired. Make sure it is a production token, not a Sandbox one."
           : "This access token is invalid or expired. In development, use a Polar Sandbox token.",
       status: 400,
     })
   }
  if (denied.length > 0) {
    throw new AppError({
      error: "MISSING_POLAR_SCOPES",
      toast: `Your token is missing these scopes: ${denied
        .map((d) => d.scope)
        .join(", ")}`,
      status: 400,
    })
  }
  if (results.some((r) => !r.res.ok)) {
    throw new AppError({
      error: "POLAR_ERROR",
      toast: "Polar returned an unexpected error. Please try again.",
      status: 502,
    })
  }
}

export async function createPolarWebhookEndpoint(
  token: string,
  url: string
): Promise<{ id: string; secret: string; organizationId: string }> {
  const res = await polarFetch(token, "/v1/webhooks/endpoints", {
    method: "POST",
    body: {
      url,
      format: "raw",
      events: [...POLAR_WEBHOOK_EVENTS],
      api_version: POLAR_API_VERSION,
      name: "RefearnApp",
    },
  })

  if (res.status === 401 || res.status === 403) {
    throw new AppError({
      error: "MISSING_POLAR_SCOPES",
      toast: "Your token is missing the webhooks:write scope",
      status: 400,
    })
  }
  if (!res.ok || !res.data?.id || !res.data?.secret) {
    // 422 here usually means the URL is not public https (e.g. localhost)
    throw new AppError({
      error: "POLAR_WEBHOOK_CREATE_FAILED",
      toast: res.message
        ? `Polar rejected the webhook: ${res.message}`
        : "Could not create the webhook endpoint in Polar",
      status: res.status === 422 ? 400 : 502,
    })
  }

  return {
    id: res.data.id,
    secret: res.data.secret,
    organizationId: res.data.organization_id,
  }
}

/** Returns the HTTP status. 404 means it was already gone. */
export async function deletePolarWebhookEndpoint(
  token: string,
  endpointId: string
): Promise<number> {
  const res = await polarFetch(token, `/v1/webhooks/endpoints/${endpointId}`, {
    method: "DELETE",
  })
  return res.status
}
