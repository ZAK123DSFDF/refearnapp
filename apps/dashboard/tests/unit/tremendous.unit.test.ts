import crypto from "node:crypto"
import { describe, it, expect, vi, afterEach } from "vitest"
import {
  detectTremendousEnv,
  getTremendousBaseUrl,
  getTremendousCampaigns,
  TremendousApiError,
} from "@/lib/server/tremendous/client"
import { verifyTremendousWebhook } from "@/lib/server/tremendous/verifyTremendousWebhook"
import { getNextFirstOfMonthUtc } from "@/lib/server/tremendous/executeTremendousPayout"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("Tremendous env detection", () => {
  it("detects sandbox for TEST_ keys and production for PROD_ keys", () => {
    expect(detectTremendousEnv("TEST_abc123")).toBe("sandbox")
    expect(detectTremendousEnv("  TEST_abc123  ")).toBe("sandbox")
    expect(detectTremendousEnv("PROD_xyz789")).toBe("production")

    expect(getTremendousBaseUrl("TEST_abc123")).toBe(
      "https://testflight.tremendous.com/api/v2"
    )
    expect(getTremendousBaseUrl("PROD_xyz789")).toBe(
      "https://www.tremendous.com/api/v2"
    )
  })
})

describe("verifyTremendousWebhook", () => {
  const secret = "wh_private_key_123"
  const body = JSON.stringify({
    uuid: "u1",
    event: "REWARDS.DELIVERY.SUCCEEDED",
  })
  const hex = crypto
    .createHmac("sha256", secret)
    .update(body, "utf8")
    .digest("hex")

  it("accepts valid sha256= prefixed and bare hex signatures", () => {
    expect(verifyTremendousWebhook(body, `sha256=${hex}`, secret)).toBe(true)
    expect(verifyTremendousWebhook(body, hex, secret)).toBe(true)
  })

  it("rejects tampered body, wrong secret, missing or malformed headers", () => {
    expect(verifyTremendousWebhook(body + " ", `sha256=${hex}`, secret)).toBe(
      false
    )
    expect(verifyTremendousWebhook(body, `sha256=${hex}`, "other_secret")).toBe(
      false
    )
    expect(verifyTremendousWebhook(body, null, secret)).toBe(false)
    expect(verifyTremendousWebhook(body, "", secret)).toBe(false)
    expect(verifyTremendousWebhook(body, "sha256=short", secret)).toBe(false)
  })
})

describe("getNextFirstOfMonthUtc", () => {
  it("returns 1st of next month at 00:00:00 UTC including year rollover", () => {
    expect(
      getNextFirstOfMonthUtc(new Date("2026-04-15T14:30:00Z")).toISOString()
    ).toBe("2026-05-01T00:00:00.000Z")

    expect(
      getNextFirstOfMonthUtc(new Date("2026-12-25T03:00:00Z")).toISOString()
    ).toBe("2027-01-01T00:00:00.000Z")

    expect(
      getNextFirstOfMonthUtc(new Date("2026-06-01T00:00:00Z")).toISOString()
    ).toBe("2026-07-01T00:00:00.000Z")
  })
})

describe("TremendousApiError mapping", () => {
  it("parses API error messages and preserves HTTP status codes", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ errors: { message: "Invalid API key" } }),
            { status: 401, headers: { "Content-Type": "application/json" } }
          )
        )
    )

    await expect(getTremendousCampaigns("TEST_bad")).rejects.toMatchObject({
      name: TremendousApiError.name,
      status: 401,
      message: "Invalid API key",
    })
  })
})
