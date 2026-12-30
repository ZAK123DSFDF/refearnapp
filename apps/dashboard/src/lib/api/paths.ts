import { withQuery } from "@/lib/api/utils"
import { OrderDir, OrderBy } from "@/lib/types/analytics/orderTypes"

// =============================================================================
// 🤳 AFFILIATE DASHBOARD PATHS
// =============================================================================

export const GET_AFFILIATE_REFERRALS_TABLE_PATH = (
  orgId: string,
  query: { offset?: number }
) => withQuery(`/api/affiliate/${orgId}/dashboard/referrals`, query)
export const GET_AFFILIATE_KPI_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(`/api/affiliate/${orgId}/dashboard/analytics/kpi`, {
    year,
    month,
    startDate,
    endDate,
  })
export const GET_AFFILIATE_PROMOTION_CODES_PATH = (
  orgId: string,
  query: { offset?: number }
) => withQuery(`/api/affiliate/${orgId}/dashboard/coupons`, query)
export const GET_AFFILIATE_REFERRERS_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string,
  dimension?: "referrer" | "device" | "browser"
) =>
  withQuery(`/api/affiliate/${orgId}/dashboard/analytics/referrers`, {
    year,
    month,
    startDate,
    endDate,
    dimension,
  })
export const GET_AFFILIATE_TIME_SERIES_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(`/api/affiliate/${orgId}/dashboard/analytics/time-series`, {
    year,
    month,
    startDate,
    endDate,
  })
export const GET_AFFILIATE_LINKS_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(`/api/affiliate/${orgId}/dashboard/links`, {
    year,
    month,
    startDate,
    endDate,
  })
export const GET_AFFILIATE_PAYMENT = (orgId: string, year?: number) =>
  withQuery(`/api/affiliate/${orgId}/dashboard/payment`, { year })
export const GET_AFFILIATE_PAYMENT_METHOD_PATH = (orgId: string) =>
  `/api/affiliate/${orgId}/dashboard/profile/payment-method`

// =============================================================================
// 🏢 ORGANIZATION (OWNER) DASHBOARD PATHS
// =============================================================================
export const GET_ORG_BRANDING_PATH = (orgId: string) =>
  `/api/organization/${orgId}/branding`
export const GET_ORG_REFERRALS_TABLE_PATH = (
  orgId: string,
  query: { offset?: number }
) => withQuery(`/api/organization/${orgId}/dashboard/referrals`, query)
export const GET_AFFILIATE_LOOKUP_PATH = (
  orgId: string,
  query: { offset: number; context: "admin" | "team"; search?: string }
) => withQuery(`/api/organization/${orgId}/affiliate-lookup`, query)
export const GET_ORG = (
  orgId: string,
  context: "public" | "affiliate" | "admin" | "team" = "public"
) => `/api/organization/${orgId}/org?context=${context}`
export const GET_ORG_PROMOTION_CODES_PATH = (
  orgId: string,
  query: { offset?: number; code?: string }
) => withQuery(`/api/organization/${orgId}/dashboard/coupons`, query)
export const GET_ORG_AFFILIATES_STATS_PATH = (
  orgId: string,
  query: {
    year?: number
    month?: number
    orderBy?: OrderBy
    orderDir?: OrderDir
    offset?: number
    email?: string
    status?: string
    excludeFlagged?: boolean
  }
) => withQuery(`/api/organization/${orgId}/dashboard/affiliates`, query)
export const GET_ORG_AFFILIATE_DETAIL_PATH = (
  orgId: string,
  affiliateId: string
) => `/api/organization/${orgId}/dashboard/affiliates/${affiliateId}`
export const GET_ORG_AFFILIATE_ANALYSIS_PATH = (
  orgId: string,
  affiliateId: string
) => `/api/organization/${orgId}/dashboard/affiliates/${affiliateId}/analysis`
export const GET_ORG_KPI_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(`/api/organization/${orgId}/dashboard/analytics/kpi`, {
    year,
    month,
    startDate,
    endDate,
  })

export const GET_ORG_REFERRERS_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string,
  dimension?: "referrer" | "device" | "browser"
) =>
  withQuery(`/api/organization/${orgId}/dashboard/analytics/referrers`, {
    year,
    month,
    startDate,
    endDate,
    dimension,
  })

export const GET_ORG_TIME_SERIES_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(`/api/organization/${orgId}/dashboard/analytics/time-series`, {
    year,
    month,
    startDate,
    endDate,
  })
export const GET_ORG_CUSTOMIZATION_ALL_PATH = (orgId: string) =>
  `/api/organization/${orgId}/dashboard/customization/all`
export const GET_ORG_CUSTOMIZATION_AUTH_PATH = (orgId: string) =>
  `/api/organization/${orgId}/dashboard/customization/auth`
export const GET_ORG_CUSTOMIZATION_DASHBOARD_PATH = (orgId: string) =>
  `/api/organization/${orgId}/dashboard/customization/dashboard`
export const GET_ORG_DOMAIN_MANAGE_PATH = (
  orgId: string,
  query: { offset?: number; domain?: string }
) => withQuery(`/api/organization/${orgId}/dashboard/manage-domains`, query)
export const GET_ORG_PAYOUTS_BULK_PATH = (
  orgId: string,
  query: {
    months: { month: number; year: number }[]
    mode?: "TABLE" | "EXPORT"
    offset?: number
    email?: string
    orderBy?: OrderBy
    orderDir?: OrderDir
    pendingOnly?: boolean
  }
) =>
  withQuery(
    `/api/organization/${orgId}/dashboard/payout/affiliateBulkPayout`,
    query
  )
export const GET_ORG_PAYOUTS_PATH = (
  orgId: string,
  query: {
    year?: number
    month?: number
    mode?: "TABLE" | "EXPORT"
    offset?: number
    email?: string
    orderBy?: OrderBy
    orderDir?: OrderDir
    pendingOnly?: boolean
  }
) =>
  withQuery(
    `/api/organization/${orgId}/dashboard/payout/affiliatePayout`,
    query
  )
export const GET_PROMOTION_SETTINGS = (
  orgId: string,
  codeId: string,
  context: "admin" | "team"
) =>
  withQuery(`/api/organization/${orgId}/promotion-codes/${codeId}/settings`, {
    context,
  })
export const GET_ORG_PAYOUTS_UNPAID_PATH = (orgId: string) =>
  `/api/organization/${orgId}/dashboard/payout/unpaid-months`
export const GET_ORG_TEAM_MEMBERS_PATH = (
  orgId: string,
  query: { offset?: number; email?: string }
) => withQuery(`/api/organization/${orgId}/dashboard/teams`, query)
export const GET_ACTIVE_DOMAIN_PATH = (orgId: string) =>
  `/api/organization/${orgId}/domain/active`
export const GET_ORG_CURRENCY_PATH = (orgId: string) =>
  `/api/organization/${orgId}/currency`

// =============================================================================
// 👥 TEAM (STAFF) DASHBOARD PATHS
// =============================================================================
export const GET_TEAM_AFFILIATE_DETAIL_PATH = (
  orgId: string,
  affiliateId: string
) => `/api/organization/${orgId}/teams/dashboard/affiliates/${affiliateId}`
export const GET_TEAM_AFFILIATE_ANALYSIS_PATH = (
  orgId: string,
  affiliateId: string
) =>
  `/api/organization/${orgId}/teams/dashboard/affiliates/${affiliateId}/analysis`
export const GET_TEAM_REFERRALS_TABLE_PATH = (
  orgId: string,
  query: { offset?: number }
) => withQuery(`/api/organization/${orgId}/teams/dashboard/referrals`, query)
export const GET_TEAM_PROMOTION_CODES_PATH = (
  orgId: string,
  query: { offset?: number; code?: string }
) => withQuery(`/api/organization/${orgId}/teams/dashboard/coupons`, query)
export const GET_TEAM_AFFILIATES_STATS_PATH = (
  orgId: string,
  query: {
    year?: number
    month?: number
    orderBy?: OrderBy
    orderDir?: OrderDir
    offset?: number
    email?: string
    status?: string
    excludeFlagged?: boolean
  }
) => withQuery(`/api/organization/${orgId}/teams/dashboard/affiliates`, query)
export const GET_TEAM_KPI_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(`/api/organization/${orgId}/teams/dashboard/analytics/kpi`, {
    year,
    month,
    startDate,
    endDate,
  })

export const GET_TEAM_REFERRERS_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string,
  dimension?: "referrer" | "device" | "browser"
) =>
  withQuery(`/api/organization/${orgId}/teams/dashboard/analytics/referrers`, {
    year,
    month,
    startDate,
    endDate,
    dimension,
  })

export const GET_TEAM_TIME_SERIES_PATH = (
  orgId: string,
  year?: number,
  month?: number,
  startDate?: string,
  endDate?: string
) =>
  withQuery(
    `/api/organization/${orgId}/teams/dashboard/analytics/time-series`,
    { year, month, startDate, endDate }
  )
export const GET_TEAM_DOMAIN_MANAGE_PATH = (
  orgId: string,
  query: { offset?: number; domain?: string }
) =>
  withQuery(`/api/organization/${orgId}/teams/dashboard/manage-domains`, query)
export const GET_TEAM_PAYOUTS_BULK_PATH = (
  orgId: string,
  query: {
    months: { month: number; year: number }[]
    mode?: "TABLE" | "EXPORT"
    offset?: number
    email?: string
    orderBy?: OrderBy
    orderDir?: OrderDir
    pendingOnly?: boolean
  }
) =>
  withQuery(
    `/api/organization/${orgId}/teams/dashboard/payout/affiliateBulkPayout`,
    query
  )
export const GET_TEAM_PAYOUTS_PATH = (
  orgId: string,
  query: {
    year?: number
    month?: number
    mode?: "TABLE" | "EXPORT"
    offset?: number
    email?: string
    orderBy?: OrderBy
    orderDir?: OrderDir
    pendingOnly?: boolean
  }
) =>
  withQuery(
    `/api/organization/${orgId}/teams/dashboard/payout/affiliatePayout`,
    query
  )
export const GET_TEAM_PAYOUTS_UNPAID_PATH = (orgId: string) =>
  `/api/organization/${orgId}/teams/dashboard/payout/unpaid-months`
