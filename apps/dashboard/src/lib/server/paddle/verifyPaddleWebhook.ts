import crypto from "node:crypto"

/**
 * Verifies the `Paddle-Signature` header ("ts=...;h1=...").
 * - several h1 values are allowed (Paddle sends two while a secret is rotating)
 * - constant-time comparison
 * - the timestamp must be recent (Paddle signs every delivery attempt fresh)
 */
export function verifyPaddleWebhook(
  rawBody: string,
  header: string,
  secret: string,
  toleranceSeconds = 300,
  nowMs = Date.now()
): boolean {
  let ts: string | undefined
  const signatures: string[] = []

  for (const part of header.split(";")) {
    const i = part.indexOf("=")
    if (i < 0) continue
    const key = part.slice(0, i).trim()
    const value = part.slice(i + 1).trim()
    if (key === "ts") ts = value
    else if (key === "h1") signatures.push(value)
  }

  if (!ts || !/^\d+$/.test(ts) || signatures.length === 0) return false
  if (Math.abs(nowMs / 1000 - Number(ts)) > toleranceSeconds) return false

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}:${rawBody}`)
    .digest()

  return signatures.some((sig) => {
    if (!/^[0-9a-f]+$/i.test(sig) || sig.length !== expected.length * 2)
      return false
    return crypto.timingSafeEqual(Buffer.from(sig, "hex"), expected)
  })
}
