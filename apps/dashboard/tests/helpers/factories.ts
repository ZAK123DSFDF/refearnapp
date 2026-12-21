import { randomUUID } from "node:crypto"
import { db } from "@/db/drizzle"
import {
  user,
  organization,
  affiliate,
  affiliateLink,
  promotionCodes,
  organizationPolarAccount,
  organizationPaddleAccount,
  referrals,
  subscriptionExpiration,
  DurationUnit,
  ValueType,
  PaymentProvider,
} from "@/db/schema"
import { encrypt } from "@/lib/server/encryption"
import { newStandardSecret, newLegacySecret } from "./polar/sign"

/** Short unique id. Every test builds its own org with unique ids, so tests never collide. */
export const uid = () => randomUUID().replace(/-/g, "").slice(0, 10)
export const newId = (prefix: string) => `${prefix}_${uid()}`

export async function createTestOrg(
  overrides: Partial<typeof organization.$inferInsert> = {}
) {
  const suffix = uid()
  const [owner] = await db
    .insert(user)
    .values({
      name: `Owner ${suffix}`,
      email: `owner-${suffix}@test.example.com`,
    })
    .returning()

  const [org] = await db
    .insert(organization)
    .values({
      id: `org_${suffix}`,
      name: `Test Org ${suffix}`,
      websiteUrl: "simulator.test",
      userId: owner.id,
      commissionType: "PERCENTAGE",
      commissionValue: "50.00",
      commissionDurationValue: 30,
      commissionDurationUnit: "day",
      currency: "USD",
      ...overrides,
    })
    .returning()

  return { org, owner }
}

export async function createAffiliate(orgId: string) {
  const suffix = uid()
  const [aff] = await db
    .insert(affiliate)
    .values({
      name: `Affiliate ${suffix}`,
      email: `aff-${suffix}@test.example.com`,
      organizationId: orgId,
      status: "active",
      onboardingCompleted: true,
    })
    .returning()
  return aff
}

export async function createLink(orgId: string, affiliateId: string) {
  const [link] = await db
    .insert(affiliateLink)
    .values({ organizationId: orgId, affiliateId })
    .returning()
  return link
}

export async function createPolarAccount(orgId: string, secret: string) {
  const suffix = uid()
  await db.insert(organizationPolarAccount).values({
    orgId,
    polarOrganizationId: `polar_org_${suffix}`,
    webhookEndpointId: `whe_${suffix}`,
    encryptedAccessToken: encrypt("polar_oat_fake_token"),
    encryptedWebhookSecret: encrypt(secret),
  })
}

export async function createPromo(
  orgId: string,
  o: {
    externalId: string
    affiliateId?: string | null
    code?: string
    commissionType?: ValueType
    commissionValue?: string
    durationValue?: number
    durationUnit?: DurationUnit
    isActive?: boolean
    provider?: PaymentProvider
  }
) {
  const [promo] = await db
    .insert(promotionCodes)
    .values({
      code: o.code ?? `CODE_${uid()}`.toUpperCase(),
      externalId: o.externalId,
      provider: o.provider ?? "polar",
      isActive: o.isActive ?? true,
      discountType: "PERCENTAGE",
      discountValue: "10.00",
      commissionType: o.commissionType ?? "PERCENTAGE",
      commissionValue: o.commissionValue ?? "20.00",
      commissionDurationValue: o.durationValue ?? 1,
      commissionDurationUnit: o.durationUnit ?? "month",
      affiliateId: o.affiliateId ?? null,
      organizationId: orgId,
    })
    .returning()
  return promo
}

/** A referral row as created when a visitor signs up through an affiliate link (not converted yet). */
export async function createReferral(o: {
  orgId: string
  affiliateId: string
  affiliateLinkId: string
  signupEmail: string
}) {
  const [ref] = await db
    .insert(referrals)
    .values({
      organizationId: o.orgId,
      affiliateId: o.affiliateId,
      affiliateLinkId: o.affiliateLinkId,
      signupEmail: o.signupEmail.toLowerCase(),
    })
    .returning()
  return ref
}

export async function setSubscriptionExpiration(
  subscriptionId: string,
  expirationDate: Date
) {
  await db
    .insert(subscriptionExpiration)
    .values({ subscriptionId, expirationDate })
}

export type Scenario = Awaited<ReturnType<typeof createPolarScenario>>

/**
 * Everything one Polar test needs: owner + org + affiliate + link + connected Polar account.
 * `affiliateMetadata()` builds the same JSON the simulator puts in the checkout metadata
 * (the value of the refearnapp_affiliate_cookie).
 */
export async function createPolarScenario(
  opts: {
    secretStyle?: "standard" | "legacy"
    org?: Partial<typeof organization.$inferInsert>
    withPolarAccount?: boolean
  } = {}
) {
  const { org, owner } = await createTestOrg(opts.org)
  const affiliateRow = await createAffiliate(org.id)
  const link = await createLink(org.id, affiliateRow.id)
  const secret =
    opts.secretStyle === "legacy" ? newLegacySecret() : newStandardSecret()
  if (opts.withPolarAccount !== false) await createPolarAccount(org.id, secret)

  const affiliateMetadata = (overrides: Record<string, unknown> = {}) => ({
    refearnapp_affiliate_code: JSON.stringify({
      code: link.id,
      commissionType: "percentage",
      commissionValue: 50,
      email: "buyer@example.com",
      ...overrides,
    }),
  })

  return {
    orgId: org.id,
    org,
    owner,
    affiliate: affiliateRow,
    link,
    secret,
    affiliateMetadata,
  }
}

/** org + affiliate + link, with no payment account (the Stripe route uses env secrets). */
export const createStripeScenario = () =>
  createPolarScenario({ withPolarAccount: false })

export const newPaddleSecret = () =>
  `pdl_ntfset_${randomUUID().replace(/-/g, "")}`

export async function createPaddleAccount(orgId: string, secret: string) {
  const suffix = uid()
  await db.insert(organizationPaddleAccount).values({
    orgId,
    webhookEndpointId: `ntfset_${suffix}`,
    encryptedApiKey: encrypt("pdl_sdbx_apikey_fake_token"),
    encryptedWebhookSecret: encrypt(secret),
  })
}

export type PaddleScenario = Awaited<ReturnType<typeof createPaddleScenario>>

/**
 * org + affiliate + link + connected Paddle account.
 * `customData()` builds the transaction/subscription custom_data the checkout sends
 * (the value is the affiliate cookie JSON).
 */
export async function createPaddleScenario(
  opts: {
    org?: Partial<typeof organization.$inferInsert>
    withPaddleAccount?: boolean
  } = {}
) {
  const { org, owner } = await createTestOrg(opts.org)
  const affiliateRow = await createAffiliate(org.id)
  const link = await createLink(org.id, affiliateRow.id)
  const secret = newPaddleSecret()
  if (opts.withPaddleAccount !== false) await createPaddleAccount(org.id, secret)

  const customData = (overrides: Record<string, unknown> = {}) => ({
    refearnapp_affiliate_code: JSON.stringify({
      code: link.id,
      commissionType: "PERCENTAGE",
      commissionValue: 50,
      commissionDurationValue: 30,
      commissionDurationUnit: "day",
      attributionModel: "LAST_CLICK",
      expiresAt: Date.now() + 30 * 86_400_000,
      email: "buyer@example.com",
      ...overrides,
    }),
  })

  return {
    orgId: org.id,
    org,
    owner,
    affiliate: affiliateRow,
    link,
    secret,
    customData,
  }
}
