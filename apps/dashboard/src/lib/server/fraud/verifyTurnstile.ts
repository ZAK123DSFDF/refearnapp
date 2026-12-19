import "server-only"

interface TurnstileVerifyResponse {
  success: boolean
  "error-codes"?: string[]
}

export async function verifyTurnstile(
  token: string | undefined | null,
  remoteIp?: string | null
): Promise<{ ok: boolean; errorCodes?: string[] }> {
  const secret = process.env.TURNSTILE_SECRET_KEY

  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      console.error("TURNSTILE_SECRET_KEY is not configured in production")
      return { ok: false, errorCodes: ["missing-input-secret"] }
    }
    console.warn(
      "⚠️ TURNSTILE_SECRET_KEY not set — skipping Turnstile verification in non-production"
    )
    return { ok: true }
  }

  if (!token || typeof token !== "string" || !token.trim()) {
    return { ok: false, errorCodes: ["missing-input-response"] }
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: token.trim(),
    })
    if (remoteIp) {
      body.set("remoteip", remoteIp)
    }

    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal: AbortSignal.timeout(8_000),
      }
    )

    if (!res.ok) {
      return { ok: false, errorCodes: [`http-${res.status}`] }
    }

    const data = (await res.json()) as TurnstileVerifyResponse
    return {
      ok: data.success === true,
      errorCodes: data["error-codes"],
    }
  } catch (err) {
    console.error("Turnstile verification error:", err)
    return { ok: false, errorCodes: ["verify-request-failed"] }
  }
}
