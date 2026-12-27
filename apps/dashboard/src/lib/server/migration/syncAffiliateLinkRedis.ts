import "server-only"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organization } from "@/db/schema"
import { redis } from "@/lib/redis"
import type { RedisLinkMetadata } from "@/lib/types/organization/redisLinkMetadata"

export async function syncAffiliateLinksToRedis(
  orgId: string,
  codes: string[]
): Promise<number> {
  const uniqueCodes = Array.from(new Set(codes.filter(Boolean)))
  if (uniqueCodes.length === 0) return 0

  const org = await db.query.organization.findFirst({
    where: eq(organization.id, orgId),
  })
  if (!org) return 0

  const [userSub, userPurchase] = await Promise.all([
    db.query.subscription.findFirst({
      where: (s, { eq: eqOp }) => eqOp(s.userId, org.userId),
    }),
    db.query.purchase.findFirst({
      where: (p, { eq: eqOp }) => eqOp(p.userId, org.userId),
    }),
  ])

  const domain = org.websiteUrl.replace(/^https?:\/\//, "")
  const planType = userPurchase ? userPurchase.tier : userSub?.plan || "FREE"
  const paymentType = userPurchase ? "ONE-TIME" : "SUBSCRIPTION"
  const expiresAt = userSub?.expiresAt
    ? userSub.expiresAt.toISOString()
    : "null"

  const redisMetadata: RedisLinkMetadata = {
    orgId: org.id,
    ownerId: org.userId,
    planType,
    paymentType,
    expiresAt,
    name: org.name,
    websiteUrl: domain,
    referralParam: org.referralParam || "ref",
    supportEmail: org.supportEmail || "",
    cookieLifetimeValue: String(org.cookieLifetimeValue),
    cookieLifetimeUnit: org.cookieLifetimeUnit || "day",
    commissionType: org.commissionType || "percentage",
    commissionValue: String(org.commissionValue),
    commissionDurationValue: String(org.commissionDurationValue),
    commissionDurationUnit: org.commissionDurationUnit || "day",
    attributionModel: org.attributionModel,
    currency: org.currency,
  }

  const payload = JSON.stringify(redisMetadata)

  const CHUNK_SIZE = 100
  let synced = 0
  for (let i = 0; i < uniqueCodes.length; i += CHUNK_SIZE) {
    const chunk = uniqueCodes.slice(i, i + CHUNK_SIZE)
    const pipeline = redis.pipeline()
    for (const code of chunk) {
      pipeline.set(`ref:${code}`, payload)
    }
    await pipeline.exec()
    synced += chunk.length
  }

  return synced
}
