import "server-only"
import { Webhook } from "standardwebhooks"

/**
 * Verifies a Polar delivery. Uses the Standard Webhooks spec, which also checks
 * the timestamp (replay protection) and compares signatures in constant time.
 *
 * - Secrets generated on/after 2026-09-08 are Standard Webhooks: used as-is.
 * - Older secrets are signed with the UTF-8 bytes of the full secret string,
 *   so we retry with the base64 of that string.
 */
export function verifyPolarWebhook(
  rawBody: string,
  headers: Headers,
  secret: string
): boolean {
  const h = {
    "webhook-id": headers.get("webhook-id") ?? "",
    "webhook-timestamp": headers.get("webhook-timestamp") ?? "",
    "webhook-signature": headers.get("webhook-signature") ?? "",
  }
  if (!h["webhook-id"] || !h["webhook-timestamp"] || !h["webhook-signature"]) {
    return false
  }

  const candidateKeys = [
    secret,
    Buffer.from(secret, "utf8").toString("base64"),
  ]

  for (const key of candidateKeys) {
    try {
      new Webhook(key).verify(rawBody, h)
      return true
    } catch {
      // try the next key format
    }
  }
  return false
}
