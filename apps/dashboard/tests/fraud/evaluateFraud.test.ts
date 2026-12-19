import { describe, it, expect, beforeEach, vi } from "vitest"
import { addDays } from "date-fns"
import { db } from "@/db/drizzle"
import { affiliate, affiliatePayoutMethod } from "@/db/schema"
import { evaluateFraud } from "@/lib/server/fraud/evaluateFraud"
import {
  FRAUD_WEIGHTS,
  VELOCITY_LIMITS,
} from "@/lib/server/fraud/constants"
import { createTestOrg, uid } from "../helpers/factories"
import { expectCloseTo } from "../helpers/queries"
import { fakeRedis } from "../setup/fakeRedis"

async function makeAffiliate(
  orgId: string,
  overrides: Partial<typeof affiliate.$inferInsert> = {},
  paypalEmail?: string
) {
  const suffix = uid()
  const [aff] = await db
    .insert(affiliate)
    .values({
      name: `Aff ${suffix}`,
      email: `a.b.${suffix}@gmail.com`,
      signupIp: "203.0.113.10",
      organizationId: orgId,
      status: "active",
      onboardingCompleted: true,
      ...overrides,
    })
    .returning()

  if (paypalEmail) {
    await db.insert(affiliatePayoutMethod).values({
      affiliateId: aff.id,
      provider: "paypal",
      accountIdentifier: paypalEmail,
      isDefault: true,
    })
  }
  return aff
}

describe("evaluateFraud", () => {
  let orgId: string

  beforeEach(async () => {
    const { org } = await createTestOrg({ holdPeriodDays: 30 })
    orgId = org.id
  })

  it("clean buyer returns score 0, pending status, and holdUntil = now + holdPeriodDays", async () => {
    const aff = await makeAffiliate(orgId)
    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "  CleanBuyer@Example.com ",
      buyerIp: "198.51.100.20, 10.0.0.1",
      holdPeriodDays: 30,
    })

    expect(res).toMatchObject({
      suspicionScore: 0,
      suspicionReasons: [],
      status: "pending",
      buyerEmail: "cleanbuyer@example.com",
      buyerIp: "198.51.100.20",
    })
    expectCloseTo(res.holdUntil!, addDays(new Date(), 30))
  })

  it("sets holdUntil to null when holdPeriodDays is 0", async () => {
    const aff = await makeAffiliate(orgId)
    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "buyer@example.com",
      holdPeriodDays: 0,
    })
    expect(res.holdUntil).toBeNull()
  })

  it("flags normalized Gmail dot + +alias + googlemail self-referral (+80)", async () => {
    const aff = await makeAffiliate(orgId)
    const localNoDots = aff.email.split("@")[0].replace(/\./g, "")

    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: `${localNoDots}+self@googlemail.com`,
      buyerIp: "198.51.100.99",
      holdPeriodDays: 14,
    })

    expect(res.suspicionScore).toBe(FRAUD_WEIGHTS.self_referral_email)
    expect(res.suspicionReasons).toEqual(["self_referral_email"])
    expect(res.status).toBe("flagged")
  })

  it("flags when buyer email matches affiliate default payout email", async () => {
    const aff = await makeAffiliate(orgId, {}, "payout.wallet@gmail.com")
    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "payoutwallet+test@gmail.com",
      holdPeriodDays: 30,
    })

    expect(res.suspicionScore).toBe(80)
    expect(res.suspicionReasons).toEqual(["self_referral_email"])
    expect(res.status).toBe("flagged")
  })

  it("scores IP match (+40) as pending (not auto-flagged), including IPv6 /64", async () => {
    const aff = await makeAffiliate(orgId, {
      signupIp: "2001:0db8:85a3:0001:aaaa::1",
    })

    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "legit@example.com",
      buyerIp: "2001:0db8:85a3:0001:bbbb::9",
      holdPeriodDays: 30,
    })

    expect(res.suspicionScore).toBe(FRAUD_WEIGHTS.ip_match)
    expect(res.suspicionReasons).toEqual(["ip_match"])
    expect(res.status).toBe("pending")
  })

  it("triggers high_velocity (+50) when email limit exceeded (normalized alias shares bucket)", async () => {
    const aff = await makeAffiliate(orgId)
    for (let i = 0; i < VELOCITY_LIMITS.email; i++) {
      const r = await evaluateFraud({
        orgId,
        affiliateId: aff.id,
        buyerEmail: `repeat+try${i}@example.com`,
        buyerIp: `198.51.100.${i + 1}`,
        holdPeriodDays: 30,
      })
      expect(r.suspicionReasons).not.toContain("high_velocity")
    }

    const spike = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "repeat+final@example.com",
      buyerIp: "198.51.100.200",
      holdPeriodDays: 30,
    })
    expect(spike.suspicionScore).toBe(FRAUD_WEIGHTS.high_velocity)
    expect(spike.suspicionReasons).toEqual(["high_velocity"])
    expect(spike.status).toBe("pending")
  })

  it("triggers high_velocity when IP limit exceeded and flags when combined with ip_match (90)", async () => {
    const aff = await makeAffiliate(orgId, { signupIp: "203.0.113.77" })
    for (let i = 0; i < VELOCITY_LIMITS.ip; i++) {
      await evaluateFraud({
        orgId,
        affiliateId: aff.id,
        buyerEmail: `buyer${i}@example.com`,
        buyerIp: "203.0.113.77",
        holdPeriodDays: 30,
      })
    }

    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "buyer-last@example.com",
      buyerIp: "203.0.113.77",
      holdPeriodDays: 30,
    })
    expect(res.suspicionScore).toBe(90)
    expect(res.suspicionReasons).toEqual(["ip_match", "high_velocity"])
    expect(res.status).toBe("flagged")
  })

  it("caps combined score (80 + 40 + 50) at 100", async () => {
    const aff = await makeAffiliate(orgId, { signupIp: "203.0.113.88" })
    for (let i = 0; i < VELOCITY_LIMITS.ip; i++) {
      await evaluateFraud({
        orgId,
        affiliateId: aff.id,
        buyerEmail: `other${i}@example.com`,
        buyerIp: "203.0.113.88",
        holdPeriodDays: 30,
      })
    }

    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: aff.email,
      buyerIp: "203.0.113.88",
      holdPeriodDays: 30,
    })
    expect(res.suspicionScore).toBe(100)
    expect(res.suspicionReasons).toEqual([
      "self_referral_email",
      "ip_match",
      "high_velocity",
    ])
    expect(res.status).toBe("flagged")
  })

  it("skips velocity check on automated renewals", async () => {
    const aff = await makeAffiliate(orgId)
    for (let i = 0; i < VELOCITY_LIMITS.affiliate + 5; i++) {
      const res = await evaluateFraud({
        orgId,
        affiliateId: aff.id,
        buyerEmail: "subscriber@example.com",
        buyerIp: "198.51.100.55",
        holdPeriodDays: 30,
        isRenewal: true,
      })
      expect(res.suspicionScore).toBe(0)
      expect(res.suspicionReasons).toEqual([])
    }
  })

  it("degrades gracefully if Redis throws during velocity check", async () => {
    const aff = await makeAffiliate(orgId)
    const spy = vi
      .spyOn(fakeRedis, "incr")
      .mockRejectedValueOnce(new Error("redis down"))
    const errLog = vi.spyOn(console, "error").mockImplementation(() => {})

    const res = await evaluateFraud({
      orgId,
      affiliateId: aff.id,
      buyerEmail: "safe@example.com",
      buyerIp: "198.51.100.1",
      holdPeriodDays: 30,
    })
    expect(res.suspicionScore).toBe(0)
    expect(res.status).toBe("pending")

    spy.mockRestore()
    errLog.mockRestore()
  })
})
