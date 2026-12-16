import crypto from "node:crypto"
import { Webhook } from "standardwebhooks"

/**
 * Signs a body exactly like Polar does (Standard Webhooks).
 *  - "whsec_..." secrets are used as-is (new style)
 *  - any other secret is the legacy style: key = base64(utf8(secret))
 * Mirrors verifyPolarWebhook(), so it works for both formats.
 */
export function signPolar(
  body: string,
  secret: string,
  opts: { timestamp?: Date; id?: string } = {}
) {
  const id = opts.id ?? `msg_${crypto.randomUUID()}`
  const ts = opts.timestamp ?? new Date()
  const key = secret.startsWith("whsec_")
    ? secret
    : Buffer.from(secret, "utf8").toString("base64")
  return {
    "content-type": "application/json",
    "webhook-id": id,
    "webhook-timestamp": String(Math.floor(ts.getTime() / 1000)),
    "webhook-signature": new Webhook(key).sign(id, ts, body),
  }
}

export const newStandardSecret = () =>
  "whsec_" + crypto.randomBytes(24).toString("base64")
export const newLegacySecret = () =>
  "polar_whs_" + crypto.randomBytes(16).toString("hex")
