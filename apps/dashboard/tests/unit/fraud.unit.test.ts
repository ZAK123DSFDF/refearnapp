import { describe, it, expect, vi, afterEach } from "vitest"
import { normalizeEmail } from "@/lib/server/fraud/normalizeEmail"
import { isDisposableEmail } from "@/lib/server/fraud/isDisposableEmail"
import {
  getClientIp,
  ipsMatch,
  normalizeIp,
} from "@/lib/server/fraud/getClientIp"
import { verifyTurnstile } from "@/lib/server/fraud/verifyTurnstile"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("normalizeEmail", () => {
  it("lowercases and trims emails", () => {
    expect(normalizeEmail("  Alice@Example.COM ")).toBe("alice@example.com")
  })

  it("strips +alias tags", () => {
    expect(normalizeEmail("alice+ref123@example.com")).toBe("alice@example.com")
    expect(normalizeEmail("alice+a+b@gmail.com")).toBe("alice@gmail.com")
  })

  it("removes dots and normalizes googlemail.com for Gmail", () => {
    expect(normalizeEmail("a.l.i.c.e+test@googlemail.com")).toBe(
      "alice@gmail.com"
    )
    expect(normalizeEmail("a.b.c@gmail.com")).toBe("abc@gmail.com")
  })

  it("preserves dots for non-Gmail domains", () => {
    expect(normalizeEmail("first.last+tag@company.com")).toBe(
      "first.last@company.com"
    )
  })

  it("handles null, undefined, and empty strings", () => {
    expect(normalizeEmail(null)).toBe("")
    expect(normalizeEmail(undefined)).toBe("")
    expect(normalizeEmail("")).toBe("")
  })
})

describe("isDisposableEmail", () => {
  it("blocks known disposable email domains", () => {
    expect(isDisposableEmail("spam@mailinator.com")).toBe(true)
    expect(isDisposableEmail("USER@10MINUTEMAIL.COM")).toBe(true)
    expect(isDisposableEmail("temp@guerrillamail.com")).toBe(true)
  })

  it("blocks subdomains of disposable domains", () => {
    expect(isDisposableEmail("user@sub.deep.mailinator.com")).toBe(true)
  })

  it("allows normal email domains", () => {
    expect(isDisposableEmail("alice@gmail.com")).toBe(false)
    expect(isDisposableEmail("founder@acme.co.uk")).toBe(false)
    expect(isDisposableEmail("partner@refearnapp.com")).toBe(false)
  })

  it("returns false for malformed inputs without crashing", () => {
    expect(isDisposableEmail("not-an-email")).toBe(false)
    expect(isDisposableEmail("user@localhost")).toBe(false)
  })
})

describe("getClientIp / normalizeIp / ipsMatch", () => {
  it("prefers cf-connecting-ip over x-forwarded-for and x-real-ip", () => {
    const h = new Headers({
      "cf-connecting-ip": "203.0.113.5",
      "x-forwarded-for": "198.51.100.1, 10.0.0.1",
      "x-real-ip": "192.0.2.1",
    })
    expect(getClientIp(h)).toBe("203.0.113.5")
  })

  it("extracts the first IP from comma-separated x-forwarded-for", () => {
    const h = new Headers({
      "x-forwarded-for": " 198.51.100.7 , 172.16.0.1, 10.0.0.1 ",
    })
    expect(getClientIp(h)).toBe("198.51.100.7")
  })

  it("strips ::ffff: IPv4-mapped IPv6 prefix and ignores unknown", () => {
    expect(normalizeIp("::ffff:203.0.113.10")).toBe("203.0.113.10")
    expect(normalizeIp("unknown")).toBeNull()
    expect(getClientIp(new Headers())).toBeNull()
  })

  it("matches exact IPv4 and IPv6 /64 prefixes", () => {
    expect(ipsMatch("203.0.113.10", "203.0.113.10, 10.0.0.1")).toBe(true)
    expect(ipsMatch("203.0.113.10", "203.0.113.11")).toBe(false)
    expect(
      ipsMatch("2001:0db8:85a3:0001:aaaa::1", "2001:0db8:85a3:0001:bbbb::9")
    ).toBe(true)
    expect(
      ipsMatch("2001:0db8:85a3:0001::1", "2001:0db8:85a3:0002::1")
    ).toBe(false)
    expect(ipsMatch(null, "203.0.113.10")).toBe(false)
  })
})

describe("verifyTurnstile", () => {
  it("fails closed in production when TURNSTILE_SECRET_KEY is missing", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "")
    vi.stubEnv("NODE_ENV", "production")
    const res = await verifyTurnstile("token-123")
    expect(res).toEqual({ ok: false, errorCodes: ["missing-input-secret"] })
  })

  it("skips verification in non-production when secret is unset", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "")
    vi.stubEnv("NODE_ENV", "test")
    const res = await verifyTurnstile("")
    expect(res).toEqual({ ok: true })
  })

  it("rejects empty tokens without calling fetch when secret is set", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-123")
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    const res = await verifyTurnstile("   ")
    expect(res).toEqual({ ok: false, errorCodes: ["missing-input-response"] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("succeeds and forwards remoteip when Cloudflare returns success: true", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-123")
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    })
    vi.stubGlobal("fetch", fetchMock)

    const res = await verifyTurnstile("valid-token", "203.0.113.5")
    expect(res.ok).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const body = String(fetchMock.mock.calls[0][1].body)
    expect(body).toContain("secret=secret-123")
    expect(body).toContain("response=valid-token")
    expect(body).toContain("remoteip=203.0.113.5")
  })

  it("fails closed on Cloudflare error, non-2xx HTTP, or network failure", async () => {
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-123")

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: false,
          "error-codes": ["invalid-input-response"],
        }),
      })
    )
    expect(await verifyTurnstile("bad")).toEqual({
      ok: false,
      errorCodes: ["invalid-input-response"],
    })

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 503 })
    )
    expect(await verifyTurnstile("bad")).toEqual({
      ok: false,
      errorCodes: ["http-503"],
    })

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")))
    expect(await verifyTurnstile("bad")).toEqual({
      ok: false,
      errorCodes: ["verify-request-failed"],
    })
  })
})
