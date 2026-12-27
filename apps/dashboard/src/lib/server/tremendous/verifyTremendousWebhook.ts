import "server-only"
import crypto from "node:crypto"

/**
 * Verifies Tremendous's `Tremendous-Webhook-Signature` header (`sha256=<hex>`).
 */
export function verifyTremendousWebhook(
  rawBody: string,
  signatureHeader: string | null,
  privateKey: string
): boolean {
  if (!signatureHeader || !privateKey) return false

  const expectedHex = crypto
    .createHmac("sha256", privateKey)
    .update(rawBody, "utf8")
    .digest("hex")

  const providedHex = signatureHeader.trim().replace(/^sha256=/i, "")
  if (!providedHex || providedHex.length !== expectedHex.length) return false

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expectedHex, "hex"),
      Buffer.from(providedHex, "hex")
    )
  } catch {
    return false
  }
}
