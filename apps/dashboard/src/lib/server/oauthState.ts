import "server-only"
import crypto from "crypto"
import { AppError } from "@/lib/exceptions"

const TTL_MS = 10 * 60 * 1000 // link is valid for 10 minutes



function sign(payload: string) {
  // Reuses INTERNAL_SECRET (already required for the tracking worker),
  // so self-hosted installs need no new env var. OAUTH_STATE_SECRET is an optional override.
  const secret = process.env.OAUTH_STATE_SECRET || process.env.INTERNAL_SECRET
  if (!secret) {
    throw new AppError({
      error: "OAUTH_STATE_SECRET_MISSING",
      toast: "INTERNAL_SECRET must be configured on the server",
      status: 500,
    })
  }
  // The prefix keeps these signatures from being valid for any other use of the secret
  return crypto
    .createHmac("sha256", secret)
    .update(`stripe-oauth-state:${payload}`)
    .digest("base64url")
}

export function createOAuthState(orgId: string): string {
  const payload = `${orgId}.${Date.now() + TTL_MS}`
  return `${payload}.${sign(payload)}`
}

/** Returns the orgId if the state is genuine and unexpired, otherwise null. */
export function verifyOAuthState(state: string | null): string | null {
  if (!state) return null

  const sigAt = state.lastIndexOf(".")
  if (sigAt === -1) return null
  const payload = state.slice(0, sigAt)
  const signature = state.slice(sigAt + 1)

  const a = Buffer.from(signature)
  const b = Buffer.from(sign(payload))
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null

  const expAt = payload.lastIndexOf(".")
  const orgId = payload.slice(0, expAt)
  const expires = Number(payload.slice(expAt + 1))
  if (!orgId || !(expires > Date.now())) return null

  return orgId
}
