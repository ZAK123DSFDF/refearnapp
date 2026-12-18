import crypto from "node:crypto"
import { NextRequest } from "next/server"
import { POST } from "@/app/api/webhooks/stripe/route"

/** Same format Stripe sends: t=<unix>,v1=<hmac sha256 of "<t>.<body>"> */
export function signStripe(
  body: string,
  secret: string = process.env.STRIPE_WEBHOOK_SECRET!,
  timestamp: number = Math.floor(Date.now() / 1000)
) {
  const v1 = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex")
  return {
    "content-type": "application/json",
    "stripe-signature": `t=${timestamp},v1=${v1}`,
  }
}

type Opts = {
  secret?: string
  headers?: Record<string, string>
  rawBody?: string
}

/** Calls the real Stripe route handler in-process, like Stripe's delivery would. */
export async function sendStripeEvent(event: unknown, opts: Opts = {}) {
  const body = opts.rawBody ?? JSON.stringify(event)
  const headers = opts.headers ?? signStripe(body, opts.secret)
  const req = new NextRequest("http://localhost/api/webhooks/stripe", {
    method: "POST",
    body,
    headers,
  })
  const res = await (POST as any)(req, { params: Promise.resolve({}) })
  const json = await res.json().catch(() => null)
  return { status: res.status as number, json }
}
