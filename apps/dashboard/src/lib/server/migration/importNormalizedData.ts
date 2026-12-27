import "server-only"
import { and, eq, inArray } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliateClick,
  affiliateInvoice,
  affiliateLink,
  affiliatePayoutMethod,
  organization,
  payoutRecord,
  promotionCodes,
  referrals,
} from "@/db/schema"
import { generateAffiliateCode } from "@/util/idGenerators"
import { syncAffiliateLinksToRedis } from "@/lib/server/migration/syncAffiliateLinkRedis"
import type {
  MigrationImportOptions,
  MigrationResult,
  MigrationWarning,
  NormalizedMigrationData,
} from "@/lib/types/migration"

function addDecimalStrings(a: string | null | undefined, b: string): string {
  const sum = (Number(a ?? 0) || 0) + (Number(b ?? 0) || 0)
  return sum.toFixed(2)
}

export async function importNormalizedData(
  orgId: string,
  data: NormalizedMigrationData,
  options: MigrationImportOptions
): Promise<MigrationResult> {
  const warnings: MigrationWarning[] = [...data.warnings]
  const stats: MigrationResult["stats"] = {
    affiliatesCreated: 0,
    affiliatesUpdated: 0,
    affiliatesSkipped: 0,
    payoutMethodsUpserted: 0,
    linksCreated: 0,
    linksReused: 0,
    linksRenamedOnCollision: 0,
    linksSyncedToRedis: 0,
    visitorClicksInserted: 0,
    couponsCreated: 0,
    couponsSkipped: 0,
    referralsCreated: 0,
    referralsUpdated: 0,
    commissionsCreated: 0,
    commissionsSkipped: 0,
    payoutsCreated: 0,
    payoutsSkipped: 0,
  }

  const org = await db.query.organization.findFirst({
    where: eq(organization.id, orgId),
  })
  if (!org) {
    throw new Error("Organization not found")
  }

  // 1. Optional campaign settings sync onto Organization
  let appliedCampaignSettings = false
  const selectedCampaign =
    data.campaigns.find((c) => c.externalId === options.campaignExternalId) ||
    data.campaigns.find((c) => c.isDefault) ||
    data.campaigns[0]

  if (options.applyCampaignSettings && selectedCampaign) {
    await db
      .update(organization)
      .set({
        programType: selectedCampaign.programType,
        commissionType: selectedCampaign.commissionType,
        commissionValue: selectedCampaign.commissionValue,
        commissionDurationValue: selectedCampaign.commissionDurationValue,
        commissionDurationUnit: selectedCampaign.commissionDurationUnit,
        cookieLifetimeValue: selectedCampaign.cookieLifetimeValue,
        cookieLifetimeUnit: selectedCampaign.cookieLifetimeUnit,
        minimumPayoutThreshold: selectedCampaign.minimumPayoutThreshold,
        holdPeriodDays: selectedCampaign.holdPeriodDays,
        currency: selectedCampaign.currency,
        // FirstPromoter uses ?fpr=; Rewardful & Tolt use ?via=
        referralParam: data.provider === "firstpromoter" ? "fpr" : "via",
        updatedAt: new Date(),
      })
      .where(eq(organization.id, orgId))
    appliedCampaignSettings = true
  }

  // 2. Affiliates
  const existingAffiliates = await db
    .select()
    .from(affiliate)
    .where(eq(affiliate.organizationId, orgId))

  const affiliateIdByEmail = new Map<string, string>()
  const existingAffiliateByEmail = new Map<
    string,
    (typeof existingAffiliates)[number]
  >()
  for (const row of existingAffiliates) {
    const email = row.email.trim().toLowerCase()
    affiliateIdByEmail.set(email, row.id)
    existingAffiliateByEmail.set(email, row)
  }

  const affiliateIdByExternalId = new Map<string, string>()

  for (const aff of data.affiliates) {
    const email = aff.email.trim().toLowerCase()
    if (!email) continue

    if (aff.wiseEmail) {
      warnings.push({
        scope: "affiliate",
        externalId: aff.externalId,
        message: `${email} has a Wise payout email (${aff.wiseEmail}). RefearnApp supports PayPal and Tremendous payouts, so Wise was not imported.`,
      })
    }

    const existing = existingAffiliateByEmail.get(email)
    let affId: string

    if (existing) {
      affId = existing.id
      if (options.updateExistingAffiliates) {
        await db
          .update(affiliate)
          .set({
            name: aff.name || existing.name,
            status: aff.status,
            updatedAt: new Date(),
          })
          .where(eq(affiliate.id, existing.id))
        stats.affiliatesUpdated += 1
      } else {
        stats.affiliatesSkipped += 1
      }
    } else {
      const [inserted] = await db
        .insert(affiliate)
        .values({
          name: aff.name,
          email,
          type: "AFFILIATE",
          status: aff.status,
          websiteUrl: aff.websiteUrl ?? null,
          organizationId: orgId,
          onboardingCompleted: aff.onboardingCompleted ?? true,
          createdAt: aff.createdAt,
          updatedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: affiliate.id })

      if (inserted) {
        affId = inserted.id
        stats.affiliatesCreated += 1
      } else {
        const refetched = await db.query.affiliate.findFirst({
          where: and(
            eq(affiliate.organizationId, orgId),
            eq(affiliate.email, email)
          ),
          columns: { id: true },
        })
        if (!refetched) continue
        affId = refetched.id
        stats.affiliatesSkipped += 1
      }

      affiliateIdByEmail.set(email, affId)
    }

    affiliateIdByExternalId.set(aff.externalId, affId)

    // PayPal payout method
    if (aff.paypalEmail) {
      const existingMethod = await db.query.affiliatePayoutMethod.findFirst({
        where: and(
          eq(affiliatePayoutMethod.affiliateId, affId),
          eq(affiliatePayoutMethod.provider, "paypal")
        ),
      })

      if (!existingMethod) {
        await db
          .insert(affiliatePayoutMethod)
          .values({
            affiliateId: affId,
            provider: "paypal",
            accountIdentifier: aff.paypalEmail,
            isDefault: true,
          })
          .onConflictDoNothing()
        stats.payoutMethodsUpserted += 1
      } else if (
        options.updateExistingAffiliates &&
        existingMethod.accountIdentifier !== aff.paypalEmail
      ) {
        await db
          .update(affiliatePayoutMethod)
          .set({
            accountIdentifier: aff.paypalEmail,
            updatedAt: new Date(),
          })
          .where(eq(affiliatePayoutMethod.id, existingMethod.id))
        stats.payoutMethodsUpserted += 1
      }
    }
  }

  // 3. Affiliate Links (preserve token when globally free, else generate fallback)
  const linkIdByToken = new Map<string, string>()
  const linkIdsByAffiliateId = new Map<string, string[]>()
  const codesToSyncRedis: string[] = []

  // Seed with existing org links
  const existingOrgLinks = await db
    .select()
    .from(affiliateLink)
    .where(eq(affiliateLink.organizationId, orgId))
  for (const l of existingOrgLinks) {
    linkIdByToken.set(l.id, l.id)
    const list = linkIdsByAffiliateId.get(l.affiliateId) ?? []
    list.push(l.id)
    linkIdsByAffiliateId.set(l.affiliateId, list)
  }

  const requestedTokens = Array.from(
    new Set(data.links.map((l) => l.token).filter(Boolean))
  )
  const existingGlobalLinks = requestedTokens.length
    ? await db
        .select({
          id: affiliateLink.id,
          affiliateId: affiliateLink.affiliateId,
          organizationId: affiliateLink.organizationId,
        })
        .from(affiliateLink)
        .where(inArray(affiliateLink.id, requestedTokens))
    : []
  const globalLinkOwner = new Map(existingGlobalLinks.map((l) => [l.id, l]))

  const visitorImportReferrer = `${data.provider}_import`
  const existingVisitorClicks = options.importVisitorsAsClicks
    ? await db
        .select({ affiliateLinkId: affiliateClick.affiliateLinkId })
        .from(affiliateClick)
        .innerJoin(
          affiliateLink,
          eq(affiliateClick.affiliateLinkId, affiliateLink.id)
        )
        .where(
          and(
            eq(affiliateLink.organizationId, orgId),
            eq(affiliateClick.referrer, visitorImportReferrer)
          )
        )
    : []
  const linksWithImportedVisitors = new Set(
    existingVisitorClicks.map((c) => c.affiliateLinkId)
  )

  for (const link of data.links) {
    const affId = affiliateIdByExternalId.get(link.affiliateExternalId)
    if (!affId) continue

    const token = link.token.trim()
    if (!token) continue

    let resolvedCode: string
    const owner = globalLinkOwner.get(token)

    if (owner && owner.organizationId === orgId && owner.affiliateId === affId) {
      resolvedCode = owner.id
      stats.linksReused += 1
      codesToSyncRedis.push(resolvedCode)
    } else if (owner) {
      // Collision with another org or another affiliate — preserve existing links for this aff if any, else generate new
      const fallbackExisting = linkIdsByAffiliateId.get(affId)?.[0]
      if (fallbackExisting) {
        resolvedCode = fallbackExisting
        stats.linksReused += 1
      } else {
        resolvedCode = generateAffiliateCode()
        await db.insert(affiliateLink).values({
          id: resolvedCode,
          affiliateId: affId,
          organizationId: orgId,
        })
        stats.linksCreated += 1
        stats.linksRenamedOnCollision += 1
        globalLinkOwner.set(resolvedCode, {
          id: resolvedCode,
          affiliateId: affId,
          organizationId: orgId,
        })
      }
      codesToSyncRedis.push(resolvedCode)
      warnings.push({
        scope: "link",
        externalId: link.externalId,
        message: `Referral token "${token}" is already in use by another account. Assigned "${resolvedCode}" instead.`,
      })
    } else {
      await db.insert(affiliateLink).values({
        id: token,
        affiliateId: affId,
        organizationId: orgId,
      })
      resolvedCode = token
      stats.linksCreated += 1
      codesToSyncRedis.push(resolvedCode)
      globalLinkOwner.set(resolvedCode, {
        id: resolvedCode,
        affiliateId: affId,
        organizationId: orgId,
      })
    }

    linkIdByToken.set(token, resolvedCode)
    const affLinks = linkIdsByAffiliateId.get(affId) ?? []
    if (!affLinks.includes(resolvedCode)) {
      affLinks.push(resolvedCode)
      linkIdsByAffiliateId.set(affId, affLinks)
    }

    if (
      options.importVisitorsAsClicks &&
      link.visitors > 0 &&
      !linksWithImportedVisitors.has(resolvedCode)
    ) {
      await db.insert(affiliateClick).values({
        affiliateLinkId: resolvedCode,
        clickCount: link.visitors,
        referrer: visitorImportReferrer,
        deviceType: "unknown",
        browser: "unknown",
        os: "unknown",
      })
      linksWithImportedVisitors.add(resolvedCode)
      stats.visitorClicksInserted += 1
    }
  }

  // Ensure every migrated affiliate has at least one link
  for (const [, affId] of affiliateIdByExternalId) {
    if (!linkIdsByAffiliateId.get(affId)?.length) {
      const code = generateAffiliateCode()
      await db.insert(affiliateLink).values({
        id: code,
        affiliateId: affId,
        organizationId: orgId,
      })
      linkIdsByAffiliateId.set(affId, [code])
      codesToSyncRedis.push(code)
      stats.linksCreated += 1
    }
  }

  // Sync migrated codes to Redis (non-fatal if Redis hiccups, report warning)
  try {
    stats.linksSyncedToRedis = await syncAffiliateLinksToRedis(
      orgId,
      codesToSyncRedis
    )
  } catch (err) {
    warnings.push({
      scope: "link",
      message: `Links saved to DB, but Redis cache sync had an issue: ${err instanceof Error ? err.message : "Unknown error"}.`,
    })
  }

  // 4. Coupons / Promotion Codes
  if (options.importCoupons) {
    const existingPromos = await db
      .select({ externalId: promotionCodes.externalId })
      .from(promotionCodes)
      .where(eq(promotionCodes.organizationId, orgId))
    const existingPromoIds = new Set(existingPromos.map((p) => p.externalId))

    for (const coupon of data.coupons) {
      if (existingPromoIds.has(coupon.externalId)) {
        stats.couponsSkipped += 1
        continue
      }

      const affId = coupon.affiliateExternalId
        ? affiliateIdByExternalId.get(coupon.affiliateExternalId) ?? null
        : null

      await db
        .insert(promotionCodes)
        .values({
          code: coupon.code.slice(0, 255),
          externalId: coupon.externalId.slice(0, 255),
          stripeCouponId: coupon.stripeCouponId,
          provider: coupon.provider,
          isActive: coupon.isActive,
          discountType: coupon.discountType || "PERCENTAGE",
          discountValue: coupon.discountValue || "0.00",
          currency: selectedCampaign?.currency || org.currency || "USD",
          commissionType:
            selectedCampaign?.commissionType ||
            org.commissionType ||
            "PERCENTAGE",
          commissionValue:
            selectedCampaign?.commissionValue || org.commissionValue || "0.00",
          commissionDurationValue:
            coupon.durationValue ||
            selectedCampaign?.commissionDurationValue ||
            org.commissionDurationValue ||
            1,
          commissionDurationUnit:
            coupon.durationUnit ||
            selectedCampaign?.commissionDurationUnit ||
            org.commissionDurationUnit ||
            "month",
          affiliateId: affId,
          isSeenByAffiliate: true,
          organizationId: orgId,
        })
        .onConflictDoNothing()

      existingPromoIds.add(coupon.externalId)
      stats.couponsCreated += 1
    }
  }

  // Helper to resolve affiliateId + linkId from external IDs / email / token
  const resolveAffiliateAndLink = (params: {
    affiliateExternalId?: string | null
    affiliateEmail?: string | null
    linkToken?: string | null
  }): { affiliateId: string | null; linkId: string | null } => {
    const affId =
      (params.affiliateExternalId
        ? affiliateIdByExternalId.get(params.affiliateExternalId)
        : undefined) ??
      (params.affiliateEmail
        ? affiliateIdByEmail.get(params.affiliateEmail.toLowerCase())
        : undefined) ??
      null

    const linkId =
      (params.linkToken ? linkIdByToken.get(params.linkToken) : undefined) ??
      (affId ? linkIdsByAffiliateId.get(affId)?.[0] : undefined) ??
      null

    return { affiliateId: affId, linkId }
  }

  // 5. Referrals
  const referralRowByKey = new Map<
    string,
    {
      id: string
      totalRevenue: string | null
      commissionEarned: string | null
      convertedAt: Date | null
    }
  >()
  const referralKeyByExternalId = new Map<string, string>()

  if (options.importReferrals) {
    const existingReferrals = await db
      .select({
        id: referrals.id,
        signupEmail: referrals.signupEmail,
        affiliateLinkId: referrals.affiliateLinkId,
        totalRevenue: referrals.totalRevenue,
        commissionEarned: referrals.commissionEarned,
        convertedAt: referrals.convertedAt,
      })
      .from(referrals)
      .where(eq(referrals.organizationId, orgId))

    for (const r of existingReferrals) {
      if (r.signupEmail && r.affiliateLinkId) {
        const key = `${r.affiliateLinkId}:::${r.signupEmail.toLowerCase()}`
        referralRowByKey.set(key, r)
      }
    }

    for (const ref of data.referrals) {
      if (ref.state === "visitor") continue

      const { affiliateId, linkId } = resolveAffiliateAndLink({
        affiliateExternalId: ref.affiliateExternalId,
        affiliateEmail: ref.affiliateEmail,
        linkToken: ref.linkToken,
      })

      if (!affiliateId && !linkId) continue

      const email =
        ref.signupEmail ||
        (ref.customerId ? `${ref.customerId}@imported.local` : null)
      if (!email) continue

      const key = `${linkId || affiliateId}:::${email.toLowerCase()}`
      referralKeyByExternalId.set(ref.externalId, key)

      const existing = referralRowByKey.get(key)
      if (existing) {
        if (ref.convertedAt && !existing.convertedAt) {
          await db
            .update(referrals)
            .set({ convertedAt: ref.convertedAt, updatedAt: new Date() })
            .where(eq(referrals.id, existing.id))
          existing.convertedAt = ref.convertedAt
          stats.referralsUpdated += 1
        }
        continue
      }

      const [inserted] = await db
        .insert(referrals)
        .values({
          organizationId: orgId,
          affiliateId,
          affiliateLinkId: linkId,
          signupEmail: email.toLowerCase(),
          signedAt: ref.signedAt,
          convertedAt: ref.convertedAt,
          totalRevenue: "0.00",
          commissionEarned: "0.00",
          isSeenByAffiliate: true,
        })
        .returning({
          id: referrals.id,
          totalRevenue: referrals.totalRevenue,
          commissionEarned: referrals.commissionEarned,
          convertedAt: referrals.convertedAt,
        })

      if (inserted) {
        referralRowByKey.set(key, inserted)
        stats.referralsCreated += 1
      }
    }
  }

  // 6. Commissions -> affiliateInvoice
  if (options.importCommissions) {
    for (const comm of data.commissions) {
      const { linkId } = resolveAffiliateAndLink({
        affiliateExternalId: comm.affiliateExternalId,
        affiliateEmail: comm.affiliateEmail,
        linkToken: comm.linkToken,
      })

      if (!linkId) {
        stats.commissionsSkipped += 1
        warnings.push({
          scope: "commission",
          externalId: comm.externalId,
          message: `Skipped commission ${comm.externalId}: could not match an affiliate link.`,
        })
        continue
      }

      const isPaid = comm.status === "paid"
      const isRejected = comm.status === "rejected"
      const paidAmount = isPaid ? comm.commission : "0.00"
      const unpaidAmount = isPaid || isRejected ? "0.00" : comm.commission

      const inserted = await db
        .insert(affiliateInvoice)
        .values({
          paymentProvider: comm.paymentProvider,
          transactionId: comm.transactionId,
          subscriptionId: comm.subscriptionId ?? null,
          customerId: comm.customerId,
          amount: comm.amount,
          currency: comm.currency,
          rawAmount: comm.rawAmount,
          rawCurrency: comm.rawCurrency,
          commission: comm.commission,
          paidAmount,
          unpaidAmount,
          affiliateLinkId: linkId,
          reason: comm.reason,
          status: comm.status,
          holdUntil: comm.holdUntil,
          refundedAt: comm.refundedAt,
          originalCommission: comm.commission,
          buyerEmail: comm.buyerEmail,
          createdAt: comm.createdAt,
          updatedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: affiliateInvoice.id })

      if (!inserted || inserted.length === 0) {
        stats.commissionsSkipped += 1
        continue
      }

      stats.commissionsCreated += 1

      // Update matching referral revenue/commission ONLY for newly inserted invoices
      if (options.importReferrals) {
        const refKey =
          (comm.referralExternalId
            ? referralKeyByExternalId.get(comm.referralExternalId)
            : undefined) ??
          (comm.buyerEmail
            ? `${linkId}:::${comm.buyerEmail.toLowerCase()}`
            : undefined)
        const refRow = refKey ? referralRowByKey.get(refKey) : undefined
        if (refRow) {
          const nextRevenue = addDecimalStrings(
            refRow.totalRevenue,
            comm.amount
          )
          const nextCommission = addDecimalStrings(
            refRow.commissionEarned,
            comm.commission
          )
          const nextConvertedAt = refRow.convertedAt || comm.createdAt
          await db
            .update(referrals)
            .set({
              totalRevenue: nextRevenue,
              commissionEarned: nextCommission,
              convertedAt: nextConvertedAt,
              updatedAt: new Date(),
            })
            .where(eq(referrals.id, refRow.id))
          refRow.totalRevenue = nextRevenue
          refRow.commissionEarned = nextCommission
          refRow.convertedAt = nextConvertedAt
        }
      }
    }
  }

  // 7. Historical Paid Payouts -> payoutRecord (read-only history)
  if (options.importPaidPayouts) {
    for (const p of data.payouts) {
      if (p.state !== "paid") continue

      const { affiliateId } = resolveAffiliateAndLink({
        affiliateExternalId: p.affiliateExternalId,
        affiliateEmail: p.affiliateEmail,
      })

      if (!affiliateId) {
        stats.payoutsSkipped += 1
        continue
      }

      const externalKey = `${data.provider}_payout_${p.externalId}`
      const inserted = await db
        .insert(payoutRecord)
        .values({
          orgId,
          affiliateId,
          provider: "paypal",
          amount: p.amount,
          currency: p.currency,
          verificationStatus: "verified",
          externalOrderId: externalKey,
          externalRewardId: externalKey,
          paidAt: p.paidAt || p.createdAt,
          verifiedAt: p.paidAt || p.createdAt,
          createdAt: p.createdAt,
          updatedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: payoutRecord.id })

      if (inserted && inserted.length > 0) {
        stats.payoutsCreated += 1
      } else {
        stats.payoutsSkipped += 1
      }
    }
  }

  return {
    provider: data.provider,
    appliedCampaignSettings,
    stats,
    warnings,
  }
}
