import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliate } from "@/db/schema"
import { createTestOrg } from "../helpers/factories"

const mockHeaders = vi.hoisted(() => ({
  current: new Headers(),
}))

vi.mock("next/headers", () => ({
  headers: async () => mockHeaders.current,
}))

vi.mock("@/lib/verificationEmail", () => ({
  sendVerificationEmail: vi.fn(async () => undefined),
}))

vi.mock("@/lib/server/affiliate/getBaseUrl", () => ({
  getBaseUrl: async () => "http://localhost:3000",
}))

import { SignupAffiliateServer } from "@/app/affiliate/[orgId]/(auth)/signup/action"

describe("SignupAffiliateServer fraud checks", () => {
  beforeEach(() => {
    vi.stubEnv("SECRET_KEY", "vitest-jwt-secret")
    vi.stubEnv("TURNSTILE_SECRET_KEY", "vitest-turnstile-secret")
    vi.stubEnv("NEXT_PUBLIC_BASE_URL", "https://refearnapp.com")
    mockHeaders.current = new Headers({
      host: "xmm.refearnapp.com",
      "x-forwarded-for": "198.51.100.42, 10.0.0.2, 172.16.0.1",
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("blocks signup when Turnstile verification fails", async () => {
    const { org } = await createTestOrg()
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: false, "error-codes": ["invalid-input"] }),
      })
    )

    const res = await SignupAffiliateServer({
      name: "Bad Bot",
      email: "bot@example.com",
      password: "Password123!",
      organizationId: org.id,
      turnstileToken: "bad-token",
    })

    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(400)
      expect(res.error).toBe("TURNSTILE_FAILED")
    }

    const rows = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.organizationId, org.id))
    expect(rows).toHaveLength(0)
  })

  it("blocks disposable emails and disposable subdomains", async () => {
    const { org } = await createTestOrg()
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      })
    )

    for (const email of ["user@mailinator.com", "user@sub.10minutemail.com"]) {
      const res = await SignupAffiliateServer({
        name: "Temp User",
        email,
        password: "Password123!",
        organizationId: org.id,
        turnstileToken: "valid-token",
      })
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.status).toBe(400)
        expect(res.error).toBe("DISPOSABLE_EMAIL")
      }
    }

    const rows = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.organizationId, org.id))
    expect(rows).toHaveLength(0)
  })

  it("stores normalized email and clean client IP (prefers cf-connecting-ip)", async () => {
    const { org } = await createTestOrg({ programType: "application" })
    mockHeaders.current = new Headers({
      host: "xmm.refearnapp.com",
      "cf-connecting-ip": "203.0.113.99",
      "x-forwarded-for": "198.51.100.42, 10.0.0.2",
    })
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      })
    )

    const res = await SignupAffiliateServer({
      name: "Legit Partner",
      email: "  Partner@Company.COM ",
      password: "Password123!",
      organizationId: org.id,
      turnstileToken: "valid-token",
    })

    expect(res.ok).toBe(true)
    const [aff] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.organizationId, org.id))
    expect(aff).toMatchObject({
      email: "partner@company.com",
      signupIp: "203.0.113.99",
      status: "pending",
    })
  })

  it("strips proxy chain from x-forwarded-for when cf-connecting-ip is absent", async () => {
    const { org } = await createTestOrg({ programType: "open" })
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      })
    )

    const res = await SignupAffiliateServer({
      name: "Open Partner",
      email: "open@company.com",
      password: "Password123!",
      organizationId: org.id,
      turnstileToken: "valid-token",
    })

    expect(res.ok).toBe(true)
    const [aff] = await db
      .select()
      .from(affiliate)
      .where(eq(affiliate.organizationId, org.id))
    expect(aff).toMatchObject({
      signupIp: "198.51.100.42",
      status: "active",
    })
  })

  it("skips Turnstile on affiliate custom domains while still blocking disposable emails", async () => {
    const { org } = await createTestOrg({ programType: "open" })
    mockHeaders.current = new Headers({
      host: "affiliates.customclient.com",
      "cf-connecting-ip": "203.0.113.123",
    })
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    // Disposable email is still blocked
    const blocked = await SignupAffiliateServer({
      name: "Temp",
      email: "spam@mailinator.com",
      password: "Password123!",
      organizationId: org.id,
    })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) {
      expect(blocked.error).toBe("DISPOSABLE_EMAIL")
    }

    // Legit email succeeds without Turnstile token or siteverify call
    const allowed = await SignupAffiliateServer({
      name: "Custom Domain Partner",
      email: "partner@customclient.com",
      password: "Password123!",
      organizationId: org.id,
    })
    expect(allowed.ok).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
