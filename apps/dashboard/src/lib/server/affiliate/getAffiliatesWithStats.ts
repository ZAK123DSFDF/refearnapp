import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliateLink,
  affiliateClick,
  affiliateInvoice,
  organization,
  affiliatePayoutMethod,
  referrals,
  promotionCodes,
  websiteDomain,
  AffiliateStatus, // Added import
} from "@/db/schema"
import { and, desc, eq, ilike, isNull, sql } from "drizzle-orm"
import { alias } from "drizzle-orm/pg-core"
import { buildWhereWithDate } from "@/util/BuildWhereWithDate"
import { AffiliateStatsField } from "@/util/AffiliateStatFields"
import {
  buildAffiliateStatsSelect,
  ExcludableFields,
} from "@/util/BuildAffiliateStatsSelect"
import { PayoutSortKeys } from "@/lib/types/organization/PayoutSortKeys"

type OrderableFields = PayoutSortKeys

function applyOptionalLimitAndOffset<
  T extends { limit: (n: number) => any; offset: (n: number) => any },
>(q: T, limit?: number, offset?: number) {
  let query = q
  if (typeof limit === "number") {
    query = query.limit(limit)
  }
  if (typeof offset === "number") {
    query = query.offset(offset)
  }
  return query
}

export async function getAffiliatesWithStatsAction(
  orgId: string,
  year?: number,
  month?: number,
  months?: { month: number; year: number }[],
  opts?: {
    include?: AffiliateStatsField[]
    exclude?: ExcludableFields[]
    orderBy?: OrderableFields
    orderDir?: "asc" | "desc"
    limit?: number
    offset?: number
    email?: string
    status?: AffiliateStatus
    excludeFlagged?: boolean
  }
) {
  const targetStatus = opts?.status ?? "active"
  const paypalMethod = alias(affiliatePayoutMethod, "paypal_method")
  const tremendousMethod = alias(affiliatePayoutMethod, "tremendous_method")
  // 1. Clicks & Links (This part was mostly fine, but we'll keep it isolated)
  const clickSq = db
    .select({
      affiliateId: affiliate.id,
      clicks: sql`count(distinct ${affiliateClick.id})`.as("clicks"),
      links: sql`
        ARRAY_AGG(
          DISTINCT (
            CASE
              WHEN ${organization.brandedLinksEnabled} = true
                AND ${websiteDomain.domainName} IS NOT NULL
              THEN 'https://' || ${websiteDomain.domainName} || '/' || ${organization.brandedLinkPrefix} || '/' || ${affiliateLink.id}
              ELSE 'https://' || ${organization.websiteUrl} || '?' || ${organization.referralParam} || '=' || ${affiliateLink.id}
            END
          )
        )
      `.as("links"),
    })
    .from(affiliate)
    .leftJoin(organization, eq(organization.id, orgId))
    .leftJoin(
      websiteDomain,
      and(
        eq(websiteDomain.orgId, orgId),
        eq(websiteDomain.isPrimary, true),
        eq(websiteDomain.isActive, true)
      )
    )
    .leftJoin(affiliateLink, eq(affiliateLink.affiliateId, affiliate.id))
    .leftJoin(
      affiliateClick,
      buildWhereWithDate(
        [eq(affiliateClick.affiliateLinkId, affiliateLink.id)],
        affiliateClick,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(
      affiliate.id,
      organization.websiteUrl,
      organization.referralParam,
      organization.brandedLinksEnabled,
      organization.brandedLinkPrefix,
      websiteDomain.domainName
    )
    .as("click_sq")

  // 2. Signups
  const referralSq = db
    .select({
      affiliateId: affiliate.id,
      signupCount: sql`count(distinct ${referrals.id})`.as("signup_count"),
    })
    .from(affiliate)
    .leftJoin(
      referrals,
      buildWhereWithDate(
        [eq(referrals.affiliateId, affiliate.id)],
        referrals,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(affiliate.id)
    .as("ref_sq")

  /** * NEW STEP: The "Invoice Owner" Mapping
   * This identifies exactly which affiliate owns which invoice.
   * It prevents the "Fan-out" multiplication error.
   */
  const invoiceOwnerSq = db
    .select({
      invoiceId: affiliateInvoice.id,
      ownerAffiliateId:
        sql`COALESCE(${affiliateLink.affiliateId}, ${promotionCodes.affiliateId})`.as(
          "owner_id"
        ),
      commission: affiliateInvoice.commission,
      paidAmount: affiliateInvoice.paidAmount,
      unpaidAmount: affiliateInvoice.unpaidAmount,
      refundedAt: affiliateInvoice.refundedAt,
      status: affiliateInvoice.status,
      suspicionScore: affiliateInvoice.suspicionScore,
      holdUntil: affiliateInvoice.holdUntil,
      reason: affiliateInvoice.reason,
      createdAt: affiliateInvoice.createdAt, // Needed for date filtering
    })
    .from(affiliateInvoice)
    .leftJoin(
      affiliateLink,
      eq(affiliateInvoice.affiliateLinkId, affiliateLink.id)
    )
    .leftJoin(
      promotionCodes,
      eq(affiliateInvoice.promotionCodeId, promotionCodes.id)
    )
    .as("inv_owner")

  // 3. Sales & Commission Aggregation (Using the mapping above)
  const salesSqBase = db
    .select({
      affiliateId: affiliate.id,
      salesCount:
        sql<number>`count(distinct ${invoiceOwnerSq.invoiceId}) FILTER (WHERE ${invoiceOwnerSq.reason} IN ('subscription_create', 'one_time'))`.as(
          "sales_count"
        ),
      totalComm: sql<number>`sum(${invoiceOwnerSq.commission})`.as(
        "total_comm"
      ),
    })
    .from(affiliate)
    .leftJoin(
      invoiceOwnerSq,
      buildWhereWithDate(
        [
          eq(invoiceOwnerSq.ownerAffiliateId, affiliate.id),
          isNull(invoiceOwnerSq.refundedAt),
        ],
        invoiceOwnerSq,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(affiliate.id)
    .as("sales_sq")

  // 4. Isolated PAID Amount Aggregation
  const paidSq = db
    .select({
      affiliateId: affiliate.id,
      amount: sql`sum(${invoiceOwnerSq.paidAmount})`.as("paid_amount"),
    })
    .from(affiliate)
    .leftJoin(
      invoiceOwnerSq,
      buildWhereWithDate(
        [
          eq(invoiceOwnerSq.ownerAffiliateId, affiliate.id),
          isNull(invoiceOwnerSq.refundedAt),
          sql`${invoiceOwnerSq.paidAmount} > 0`,
        ],
        invoiceOwnerSq,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(affiliate.id)
    .as("paid_sq")

  // 5. Isolated UNPAID Amount Aggregation
  const unpaidSq = db
    .select({
      affiliateId: affiliate.id,
      amount: sql`sum(${invoiceOwnerSq.unpaidAmount})`.as("unpaid_amount"),
    })
    .from(affiliate)
    .leftJoin(
      invoiceOwnerSq,
      buildWhereWithDate(
        [
          eq(invoiceOwnerSq.ownerAffiliateId, affiliate.id), // Move join condition here
          isNull(invoiceOwnerSq.refundedAt),
          sql`${invoiceOwnerSq.unpaidAmount} > 0`,
        ],
        invoiceOwnerSq,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(affiliate.id)
    .as("unpaid_sq")

  // 6. Isolated Fraud Metrics Aggregation
  const fraudSq = db
    .select({
      affiliateId: affiliate.id,
      maxScore:
        sql<number>`coalesce(max(${invoiceOwnerSq.suspicionScore}), 0)`.as(
          "max_suspicion_score"
        ),
      avgScore:
        sql<number>`coalesce(round(avg(${invoiceOwnerSq.suspicionScore})), 0)`.as(
          "avg_suspicion_score"
        ),
      flaggedCount:
        sql<number>`count(distinct ${invoiceOwnerSq.invoiceId}) FILTER (WHERE ${invoiceOwnerSq.status} = 'flagged')`.as(
          "flagged_count"
        ),
    })
    .from(affiliate)
    .leftJoin(
      invoiceOwnerSq,
      buildWhereWithDate(
        [
          eq(invoiceOwnerSq.ownerAffiliateId, affiliate.id),
          isNull(invoiceOwnerSq.refundedAt),
        ],
        invoiceOwnerSq,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(affiliate.id)
    .as("fraud_sq")

  // 7. Isolated Payout Eligibility Breakdown (hold period + flagged/rejected guard)
  const eligibilitySq = db
    .select({
      affiliateId: affiliate.id,
      eligibleAmount:
        sql<number>`coalesce(sum(${invoiceOwnerSq.unpaidAmount}) FILTER (WHERE ${invoiceOwnerSq.status} NOT IN ('flagged', 'rejected') AND (${invoiceOwnerSq.holdUntil} IS NULL OR ${invoiceOwnerSq.holdUntil} <= NOW())), 0)`.as(
          "eligible_amount"
        ),
      heldAmount:
        sql<number>`coalesce(sum(${invoiceOwnerSq.unpaidAmount}) FILTER (WHERE ${invoiceOwnerSq.status} NOT IN ('flagged', 'rejected') AND ${invoiceOwnerSq.holdUntil} > NOW()), 0)`.as(
          "held_amount"
        ),
      flaggedAmount:
        sql<number>`coalesce(sum(${invoiceOwnerSq.unpaidAmount}) FILTER (WHERE ${invoiceOwnerSq.status} = 'flagged'), 0)`.as(
          "flagged_amount"
        ),
    })
    .from(affiliate)
    .leftJoin(
      invoiceOwnerSq,
      buildWhereWithDate(
        [
          eq(invoiceOwnerSq.ownerAffiliateId, affiliate.id),
          isNull(invoiceOwnerSq.refundedAt),
          sql`${invoiceOwnerSq.unpaidAmount} > 0`,
        ],
        invoiceOwnerSq,
        year,
        month,
        false,
        months
      )
    )
    .where(
      and(
        eq(affiliate.organizationId, orgId),
        eq(affiliate.status, targetStatus)
      )
    )
    .groupBy(affiliate.id)
    .as("eligibility_sq")

  // --- REST OF YOUR CODE (Final select and execution) IS CORRECT ---

  const visitsSql = sql<number>`coalesce(${clickSq.clicks}, 0)`.mapWith(Number)
  const signupsSql =
    sql<number>`coalesce(${referralSq.signupCount}, 0)`.mapWith(Number)
  const salesCountSql =
    sql<number>`coalesce(${salesSqBase.salesCount}, 0)`.mapWith(Number)
  const commissionSql =
    sql<number>`coalesce(${salesSqBase.totalComm}, 0)`.mapWith(Number)
  const paidAmountSql = sql<number>`coalesce(${paidSq.amount}, 0)`.mapWith(
    Number
  )
  const unpaidAmountSql = sql<number>`coalesce(${unpaidSq.amount}, 0)`.mapWith(
    Number
  )
  const linksSql = sql<string[]>`${clickSq.links}`
  const maxSuspicionScoreSql =
    sql<number>`coalesce(${fraudSq.maxScore}, 0)`.mapWith(Number)
  const avgSuspicionScoreSql =
    sql<number>`coalesce(${fraudSq.avgScore}, 0)`.mapWith(Number)
  const flaggedCountSql =
    sql<number>`coalesce(${fraudSq.flaggedCount}, 0)`.mapWith(Number)
  const eligibleUnpaidSql =
    sql<number>`coalesce(${eligibilitySq.eligibleAmount}, 0)`.mapWith(Number)
  const heldUnpaidSql =
    sql<number>`coalesce(${eligibilitySq.heldAmount}, 0)`.mapWith(Number)
  const flaggedUnpaidSql =
    sql<number>`coalesce(${eligibilitySq.flaggedAmount}, 0)`.mapWith(Number)

  const baseFields = buildAffiliateStatsSelect({
    ...opts,
    exclude: [
      ...(opts?.exclude ?? []),
      "visitors",
      "sales",
      "commission",
      "paid",
      "unpaid",
      "clickToSignupRate",
      "signupToPaidRate",
      "signups",
      "links",
    ] as ExcludableFields[],
  })

  const selectedFields = {
    ...baseFields,
    visitors: visitsSql,
    signups: signupsSql,
    sales: salesCountSql,
    commission: commissionSql,
    paid: paidAmountSql,
    unpaid: unpaidAmountSql,
    eligibleUnpaid: eligibleUnpaidSql,
    heldUnpaid: heldUnpaidSql,
    flaggedUnpaid: flaggedUnpaidSql,
    maxSuspicionScore: maxSuspicionScoreSql,
    avgSuspicionScore: avgSuspicionScoreSql,
    flaggedCount: flaggedCountSql,
    links: linksSql,
    currency: organization.currency,
    name: affiliate.name,
    paypalEmail: paypalMethod.accountIdentifier,
    tremendousEmail: tremendousMethod.accountIdentifier,
    clickToSignupRate:
      sql<number>`coalesce((${signupsSql})::float / nullif((${visitsSql}), 0)::float * 100, 0)`.mapWith(
        Number
      ),
    signupToPaidRate:
      sql<number>`coalesce((${salesCountSql})::float / nullif((${signupsSql}), 0)::float * 100, 0)`.mapWith(
        Number
      ),
  }

  const orderExpr = (() => {
    if (!opts?.orderBy) return undefined
    const orderByMap: Record<string, any> = {
      visits: visitsSql,
      sales: salesCountSql,
      commission: commissionSql,
      commissionPaid: paidAmountSql,
      commissionUnpaid: unpaidAmountSql,
      suspicionScore: maxSuspicionScoreSql,
      email: affiliate.email,
    }
    const base = orderByMap[opts.orderBy] ?? affiliate.email
    return opts.orderDir === "asc" ? base : desc(base)
  })()

  const whereConditions = [
    eq(affiliate.organizationId, orgId),
    eq(affiliate.status, targetStatus),
  ]
  if (opts?.email) {
    whereConditions.push(ilike(affiliate.email, `%${opts.email}%`))
  }
  if (opts?.excludeFlagged) {
    whereConditions.push(sql`coalesce(${fraudSq.flaggedCount}, 0) = 0`)
  }
  const chained = db
    .select(selectedFields)
    .from(affiliate)
    .leftJoin(clickSq, eq(clickSq.affiliateId, affiliate.id))
    .leftJoin(referralSq, eq(referralSq.affiliateId, affiliate.id))
    .leftJoin(salesSqBase, eq(salesSqBase.affiliateId, affiliate.id))
    .leftJoin(paidSq, eq(paidSq.affiliateId, affiliate.id))
    .leftJoin(unpaidSq, eq(unpaidSq.affiliateId, affiliate.id))
    .leftJoin(fraudSq, eq(fraudSq.affiliateId, affiliate.id))
    .leftJoin(eligibilitySq, eq(eligibilitySq.affiliateId, affiliate.id))
    .leftJoin(organization, eq(organization.id, orgId))
    .leftJoin(
      paypalMethod,
      and(
        eq(paypalMethod.affiliateId, affiliate.id),
        eq(paypalMethod.provider, "paypal")
      )
    )
    .leftJoin(
      tremendousMethod,
      and(
        eq(tremendousMethod.affiliateId, affiliate.id),
        eq(tremendousMethod.provider, "tremendous")
      )
    )
    .where(and(...whereConditions))
    .orderBy(...(orderExpr ? [orderExpr] : []), affiliate.id)

  return applyOptionalLimitAndOffset(chained, opts?.limit, opts?.offset)
}
