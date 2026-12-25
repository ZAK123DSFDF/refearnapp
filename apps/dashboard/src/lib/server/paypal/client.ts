import "server-only"

export type PaypalEnv = "sandbox" | "production"

export const PAYPAL_PAYOUT_WEBHOOK_EVENTS = [
  "PAYMENT.PAYOUTS-ITEM.SUCCEEDED",
  "PAYMENT.PAYOUTS-ITEM.FAILED",
  "PAYMENT.PAYOUTS-ITEM.DENIED",
  "PAYMENT.PAYOUTS-ITEM.BLOCKED",
  "PAYMENT.PAYOUTS-ITEM.RETURNED",
  "PAYMENT.PAYOUTS-ITEM.REFUNDED",
  "PAYMENT.PAYOUTS-ITEM.CANCELED",
  "PAYMENT.PAYOUTS-ITEM.UNCLAIMED",
] as const

export function getPaypalBaseUrl(env: PaypalEnv): string {
  return env === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com"
}

export class PaypalApiError extends Error {
  status: number
  code?: string
  raw?: unknown

  constructor(message: string, status: number, code?: string, raw?: unknown) {
    super(message)
    this.name = "PaypalApiError"
    this.status = status
    this.code = code
    this.raw = raw
  }
}

export async function getPaypalAccessToken(
  clientId: string,
  clientSecret: string,
  env: PaypalEnv
): Promise<string> {
  const credentials = Buffer.from(
    `${clientId.trim()}:${clientSecret.trim()}`
  ).toString("base64")

  const res = await fetch(`${getPaypalBaseUrl(env)}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
  })

  const text = await res.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  if (!res.ok || !json?.access_token) {
    const msg =
      json?.error_description ??
      (res.status === 401
        ? "Invalid PayPal Client ID or Client Secret."
        : `PayPal OAuth failed (${res.status})`)
    throw new PaypalApiError(msg, res.status, json?.error, json)
  }

  return json.access_token as string
}

async function paypalFetch<T>(
  accessToken: string,
  env: PaypalEnv,
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${getPaypalBaseUrl(env)}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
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
    const detailIssue = json?.details?.[0]?.description ?? json?.details?.[0]?.issue
    const msg =
      detailIssue ??
      json?.message ??
      (res.status === 401
        ? "Invalid PayPal credentials."
        : res.status === 403
          ? "PayPal Payouts API is not enabled on this business account."
          : `PayPal API error (${res.status})`)
    throw new PaypalApiError(msg, res.status, json?.name, json)
  }

  return json as T
}

export interface PaypalWebhook {
  id: string
  url: string
  event_types?: { name: string }[]
}

export interface PaypalBatchItemInput {
  recipient_type: "EMAIL"
  amount: { value: string; currency: string }
  receiver: string
  note: string
  sender_item_id: string
}

export interface PaypalBatchPayoutResponse {
  batch_header: {
    payout_batch_id: string
    batch_status: string
    sender_batch_header?: {
      sender_batch_id?: string
    }
  }
}

export async function listPaypalWebhooks(
  accessToken: string,
  env: PaypalEnv
): Promise<PaypalWebhook[]> {
  const res = await paypalFetch<{ webhooks?: PaypalWebhook[] }>(
    accessToken,
    env,
    "/v1/notifications/webhooks"
  )
  return res.webhooks ?? []
}

export async function createPaypalWebhook(
  accessToken: string,
  env: PaypalEnv,
  url: string
): Promise<PaypalWebhook> {
  return paypalFetch<PaypalWebhook>(
    accessToken,
    env,
    "/v1/notifications/webhooks",
    {
      method: "POST",
      body: JSON.stringify({
        url,
        event_types: PAYPAL_PAYOUT_WEBHOOK_EVENTS.map((name) => ({ name })),
      }),
    }
  )
}

export async function deletePaypalWebhook(
  accessToken: string,
  env: PaypalEnv,
  webhookId: string
): Promise<void> {
  await paypalFetch<void>(
    accessToken,
    env,
    `/v1/notifications/webhooks/${encodeURIComponent(webhookId)}`,
    { method: "DELETE" }
  )
}

export async function createPaypalBatchPayout(
  accessToken: string,
  env: PaypalEnv,
  payload: {
    batchId: string
    emailSubject?: string
    emailMessage?: string
    items: PaypalBatchItemInput[]
  }
): Promise<PaypalBatchPayoutResponse> {
  return paypalFetch<PaypalBatchPayoutResponse>(
    accessToken,
    env,
    "/v1/payments/payouts",
    {
      method: "POST",
      headers: {
        "PayPal-Request-Id": payload.batchId,
      },
      body: JSON.stringify({
        sender_batch_header: {
          sender_batch_id: payload.batchId,
          email_subject: payload.emailSubject ?? "You have a payout!",
          email_message:
            payload.emailMessage ??
            "You have received an affiliate commission payout.",
        },
        items: payload.items,
      }),
    }
  )
}

export async function verifyPaypalWebhookSignature(
  accessToken: string,
  env: PaypalEnv,
  input: {
    authAlgo: string
    certUrl: string
    transmissionId: string
    transmissionSig: string
    transmissionTime: string
    webhookId: string
    webhookEvent: unknown
  }
): Promise<boolean> {
  try {
    const res = await paypalFetch<{ verification_status?: string }>(
      accessToken,
      env,
      "/v1/notifications/verify-webhook-signature",
      {
        method: "POST",
        body: JSON.stringify({
          auth_algo: input.authAlgo,
          cert_url: input.certUrl,
          transmission_id: input.transmissionId,
          transmission_sig: input.transmissionSig,
          transmission_time: input.transmissionTime,
          webhook_id: input.webhookId,
          webhook_event: input.webhookEvent,
        }),
      }
    )
    return res.verification_status === "SUCCESS"
  } catch {
    return false
  }
}
