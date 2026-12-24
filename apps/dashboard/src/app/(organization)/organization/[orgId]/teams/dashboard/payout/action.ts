"use server"
import { ActionResult } from "@/lib/types/organization/response"
import { AffiliatePayout, PayoutRecordRow } from "@/lib/types/affiliate/affiliateStats"
import { handleAction } from "@/lib/handleAction"

import { createOrganizationAffiliatePayout } from "@/lib/organizationAction/createOrganizationAffiliatePayout"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { PayoutResult } from "@/lib/types/organization/payoutResult"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import { getAffiliatePayoutBulkData } from "@/lib/server/affiliate/getAffiliatePayoutBulkData"
import { InsertedRef } from "@/lib/types/organization/insertedRef"
import { CreatePayoutInput } from "@/lib/types/organization/createPayoutInput"
import { ExportAffiliatePayouts } from "@/lib/types/affiliate/exportAffiliatePayout"
import { ExportAffiliatePayoutsBulk } from "@/lib/types/affiliate/exportAffiliatePayoutBulk"
import {
  getOrgPayoutHistory,
  markManualPayoutPaid,
} from "@/lib/organizationAction/payoutHistoryActions"

export async function createTeamExportAffiliatePayouts({
  orgId,
  year,
  month,
  orderBy,
  orderDir,
  email,
  provider,
}: ExportAffiliatePayouts): Promise<
  ActionResult<PayoutResult<AffiliatePayout>>
> {
  return handleAction("getTeamExportAffiliatePayouts", async () => {
    const org = await getTeamAuthAction(orgId)
    return getAffiliatePayoutData(
      "EXPORT",
      org,
      orgId,
      year,
      month,
      orderBy,
      orderDir,
      undefined,
      email,
      undefined,
      provider ?? "tremendous"
    )
  })
}
export async function createTeamExportAffiliatePayoutsBulk({
  orgId,
  months,
  orderBy,
  orderDir,
  email,
  provider,
}: ExportAffiliatePayoutsBulk): Promise<
  ActionResult<PayoutResult<AffiliatePayout>>
> {
  return handleAction("getTeamExportAffiliatePayoutsBulk", async () => {
    const org = await getTeamAuthAction(orgId)
    return getAffiliatePayoutBulkData(
      "EXPORT",
      org,
      orgId,
      months,
      orderBy,
      orderDir,
      undefined,
      email,
      undefined,
      provider ?? "tremendous"
    )
  })
}
export async function createTeamAffiliatePayouts({
  orgId,
  affiliateIds,
  isUnpaid,
  months,
  provider,
  items,
}: CreatePayoutInput): Promise<ActionResult<InsertedRef[]>> {
  return handleAction("createTeamAffiliatePayouts", async () => {
    await getTeamAuthAction(orgId)
    const insertedRefs = await createOrganizationAffiliatePayout({
      orgId,
      affiliateIds,
      isUnpaid,
      months,
      provider,
      items,
    })
    return { ok: true, data: insertedRefs }
  })
}

export async function fetchTeamPayoutHistory(
  orgId: string
): Promise<ActionResult<PayoutRecordRow[]>> {
  return handleAction("fetchTeamPayoutHistory", async () => {
    await getTeamAuthAction(orgId)
    const rows = await getOrgPayoutHistory(orgId)
    return { ok: true, data: rows }
  })
}

export async function markTeamPayoutAsPaidUnverified(
  orgId: string,
  recordId: string
): Promise<ActionResult<{ updatedInvoices: number }>> {
  return handleAction("markTeamPayoutAsPaidUnverified", async () => {
    await getTeamAuthAction(orgId)
    const data = await markManualPayoutPaid(orgId, recordId)
    return {
      ok: true,
      data,
      toast: "Marked as paid (unverified)",
    }
  })
}
