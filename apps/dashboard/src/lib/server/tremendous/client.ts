import "server-only"

export type TremendousEnv = "sandbox" | "production"

export function detectTremendousEnv(apiKey: string): TremendousEnv {
  return apiKey.trim().startsWith("TEST_") ? "sandbox" : "production"
}

export function getTremendousBaseUrl(apiKey: string): string {
  return detectTremendousEnv(apiKey) === "sandbox"
    ? "https://testflight.tremendous.com/api/v2"
    : "https://www.tremendous.com/api/v2"
}

export class TremendousApiError extends Error {
  status: number
  code?: string
  raw?: unknown

  constructor(message: string, status: number, raw?: unknown) {
    super(message)
    this.name = "TremendousApiError"
    this.status = status
    this.raw = raw
  }
}

async function tremendousFetch<T>(
  apiKey: string,
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${getTremendousBaseUrl(apiKey)}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
  })

  const text = await res.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  if (!res.ok) {
    const msg =
      json?.errors?.message ??
      json?.message ??
      (res.status === 401
        ? "Invalid Tremendous API key."
        : res.status === 402
          ? "Insufficient Tremendous balance."
          : `Tremendous API error (${res.status})`)
    throw new TremendousApiError(msg, res.status, json)
  }

  return json as T
}

export interface TremendousCampaign {
  id: string
  name: string
  description?: string
}

export interface TremendousFundingSource {
  id: string
  method: string
  meta?: { available_cents?: number }
}

export interface TremendousWebhook {
  id: string
  url: string
  private_key?: string
}

export interface TremendousOrderRewardInput {
  value: { denomination: number; currency_code: string }
  campaign_id: string
  delivery: { method: "EMAIL" }
  recipient: { name: string; email: string }
}

export interface TremendousOrderResponse {
  order: {
    id: string
    external_id?: string | null
    status: string
    rewards: {
      id: string
      value: { denomination: number; currency_code: string }
      recipient: { name?: string; email?: string }
      delivery?: { method?: string; status?: string }
    }[]
  }
}

export async function getTremendousCampaigns(apiKey: string) {
  const res = await tremendousFetch<{ campaigns: TremendousCampaign[] }>(
    apiKey,
    "/campaigns"
  )
  return res.campaigns ?? []
}

export async function getTremendousFundingSources(apiKey: string) {
  const res = await tremendousFetch<{
    funding_sources: TremendousFundingSource[]
  }>(apiKey, "/funding_sources")
  return res.funding_sources ?? []
}

export async function listTremendousWebhooks(apiKey: string) {
  const res = await tremendousFetch<{ webhooks: TremendousWebhook[] }>(
    apiKey,
    "/webhooks"
  )
  return res.webhooks ?? []
}

export async function createTremendousWebhook(apiKey: string, url: string) {
  const res = await tremendousFetch<{ webhook: TremendousWebhook }>(
    apiKey,
    "/webhooks",
    {
      method: "POST",
      body: JSON.stringify({ url }),
    }
  )
  return res.webhook
}

export async function createTremendousOrder(
  apiKey: string,
  payload: {
    external_id: string
    payment: { funding_source_id: string }
    rewards: TremendousOrderRewardInput[]
  }
) {
  return tremendousFetch<TremendousOrderResponse>(apiKey, "/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function getTremendousOrder(
  apiKey: string,
  orderIdOrExtId: string
) {
  return tremendousFetch<TremendousOrderResponse>(
    apiKey,
    `/orders/${encodeURIComponent(orderIdOrExtId)}`
  )
}
export async function deleteTremendousWebhook(
  apiKey: string,
  webhookId: string
) {
  await tremendousFetch<void>(
    apiKey,
    `/webhooks/${encodeURIComponent(webhookId)}`,
    { method: "DELETE" }
  )
}
