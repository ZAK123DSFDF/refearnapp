import "server-only"
import crypto from "crypto"
import { AppError } from "@/lib/exceptions"

// Generate a key once with:  openssl rand -base64 32
// Then set ENCRYPTION_KEY in your env. Losing/changing it makes stored secrets unreadable.
function getKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY
  if (!raw) {
    throw new AppError({
      error: "ENCRYPTION_NOT_CONFIGURED",
      toast: "ENCRYPTION_KEY is not configured on the server",
      status: 500,
    })
  }
  const key = Buffer.from(raw, "base64")
  if (key.length !== 32) {
    throw new AppError({
      error: "ENCRYPTION_KEY_INVALID",
      toast: "ENCRYPTION_KEY must be 32 bytes, base64 encoded",
      status: 500,
    })
  }
  return key
}

/** Returns `v1:<iv>:<authTag>:<ciphertext>` (all base64). */
export function encrypt(plainText: string): string {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv)
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()
  return [
    "v1",
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":")
}

/** Throws if the payload was tampered with or the key is wrong. */
export function decrypt(payload: string): string {
  const [version, iv, tag, data] = payload.split(":")
  if (version !== "v1" || !iv || !tag || !data) {
    throw new Error("Invalid encrypted payload format")
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getKey(),
    Buffer.from(iv, "base64")
  )
  decipher.setAuthTag(Buffer.from(tag, "base64"))
  return Buffer.concat([
    decipher.update(Buffer.from(data, "base64")),
    decipher.final(),
  ]).toString("utf8")
}
