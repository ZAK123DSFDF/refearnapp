import "server-only"
import { addDays } from "date-fns"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliatePayoutMethod,
  CommissionStatus,
} from "@/db/schema"
import { redis } from "@/lib/redis"
import {
  FRAUD_FLAG_THRESHOLD,
  FRAUD_WEIGHTS,
  VELOCITY_LIMITS,
  VELOCITY_WINDOW_SECONDS,
} from "@/lib/server/fraud/constants"
import { normalizeEmail } from "@/lib/server/fraud/normalizeEmail"
import { ipsMatch, normalizeIp } from "@/lib/server/fraud/getClientIp"

export interface EvaluateFraudInput {
  orgId: string
  affiliateId: string
  buyerEmail?: string | null
  buyerIp?: string | null
  holdPeriodDays: number
  isRenewal?: boolean
}

export interface FraudEvaluationResult {
  suspicionScore: number
  suspicionReasons: string[]
  status: CommissionStatus
  holdUntil: Date | null
  buyerEmail: string | null
  buyerIp: string | null
}

async function checkCheckoutVelocity(
  orgId: string,
  affiliateId: string,
  normalizedBuyerEmail: string,
  buyerIp: string | null
): Promise<boolean> {
  try {
    const checks: Array<{ key: string; limit: number }> = [
      {
        key: `fraud:vel:${orgId}:aff:${affiliateId}`,
        limit: VELOCITY_LIMITS.affiliate,
      },
    ]

    if (buyerIp) {
      checks.push({
        key: `fraud:vel:${orgId}:ip:${buyerIp}`,
        limit: VELOCITY_LIMITS.ip,
      })
    }

    if (normalizedBuyerEmail) {
      checks.push({
        key: `fraud:vel:${orgId}:email:${normalizedBuyerEmail}`,
        limit: VELOCITY_LIMITS.email,
      })
    }

    const counts = await Promise.all(
      checks.map(async ({ key, limit }) => {
        const count = await redis.incr(key)
        if (count === 1) {
          await redis.expire(key, VELOCITY_WINDOW_SECONDS)
        }
        return count > limit
      })
    )

    return counts.some(Boolean)
  } catch (err) {
    // Do not break webhook ingestion if Redis temporarily fails
    console.error("Velocity check failed:", err)
    return false
  }
}

export async function evaluateFraud({
  orgId,
  affiliateId,
  buyerEmail,
  buyerIp,
  holdPeriodDays,
  isRenewal = false,
}: EvaluateFraudInput): Promise<FraudEvaluationResult> {
  const cleanBuyerEmail = buyerEmail?.trim().toLowerCase() || null
  const cleanBuyerIp = normalizeIp(buyerIp)
  const normalizedBuyerEmail = normalizeEmail(cleanBuyerEmail)

  const reasons: string[] = []
  let score = 0

  // Load affiliate email, signup IP, and default payout email
  const [aff] = await db
    .select({
      email: affiliate.email,
      signupIp: affiliate.signupIp,
    })
    .from(affiliate)
    .where(and(eq(affiliate.id, affiliateId), eq(affiliate.organizationId, orgId)))
    .limit(1)

  const [payoutMethod] = await db
    .select({
      accountIdentifier: affiliatePayoutMethod.accountIdentifier,
    })
    .from(affiliatePayoutMethod)
    .where(
      and(
        eq(affiliatePayoutMethod.affiliateId, affiliateId),
        eq(affiliatePayoutMethod.isDefault, true)
      )
    )
    .limit(1)

  if (aff) {
    // 1. Self-referral email check (normalized account email OR payout email)
    if (normalizedBuyerEmail) {
      const normalizedAffEmail = normalizeEmail(aff.email)
      const normalizedPayoutEmail = normalizeEmail(
        payoutMethod?.accountIdentifier
      )
      if (
        (normalizedAffEmail && normalizedBuyerEmail === normalizedAffEmail) ||
        (normalizedPayoutEmail &&
          normalizedBuyerEmail === normalizedPayoutEmail)
      ) {
        score += FRAUD_WEIGHTS.self_referral_email
        reasons.push("self_referral_email")
      }
    }

    // 2. IP match check (buyer IP vs affiliate signup IP)
    if (cleanBuyerIp && aff.signupIp && ipsMatch(cleanBuyerIp, aff.signupIp)) {
      score += FRAUD_WEIGHTS.ip_match
      reasons.push("ip_match")
    }
  }

  // 3. Checkout velocity check (skip automated subscription renewals)
  if (!isRenewal) {
    const isVelocitySpike = await checkCheckoutVelocity(
      orgId,
      affiliateId,
      normalizedBuyerEmail,
      cleanBuyerIp
    )
    if (isVelocitySpike) {
      score += FRAUD_WEIGHTS.high_velocity
      reasons.push("high_velocity")
    }
  }

  const suspicionScore = Math.min(100, score)
  const status: CommissionStatus =
    suspicionScore >= FRAUD_FLAG_THRESHOLD ? "flagged" : "pending"

  const days = Math.max(0, Math.round(Number(holdPeriodDays) || 0))
  const holdUntil = days > 0 ? addDays(new Date(), days) : null

  return {
    suspicionScore,
    suspicionReasons: reasons,
    status,
    holdUntil,
    buyerEmail: cleanBuyerEmail,
    buyerIp: cleanBuyerIp,
  }
}
