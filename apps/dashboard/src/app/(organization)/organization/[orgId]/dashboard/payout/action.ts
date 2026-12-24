"use server"
import { ActionResult } from "@/lib/types/organization/response"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { AffiliatePayout, PayoutRecordRow } from "@/lib/types/affiliate/affiliateStats"
import { handleAction } from "@/lib/handleAction"
import { createOrganizationAffiliatePayout } from "@/lib/organizationAction/createOrganizationAffiliatePayout"
import { PayoutResult } from "@/lib/types/organization/payoutResult"
import { getAffiliatePayoutData } from "@/lib/server/affiliate/getAffiliatePayoutData"
import { getAffiliatePayoutBulkData } from "@/lib/server/affiliate/getAffiliatePayoutBulkData"
import { InsertedRef } from "@/lib/types/organization/insertedRef"
import { CreatePayoutInput } from "@/lib/types/organization/createPayoutInput"
import { ExportAffiliatePayoutsBulk } from "@/lib/types/affiliate/exportAffiliatePayoutBulk"
import { ExportAffiliatePayouts } from "@/lib/types/affiliate/exportAffiliatePayout"
import {
  getOrgPayoutHistory,
  markManualPayoutPaid,
} from "@/lib/organizationAction/payoutHistoryActions"

export async function createExportAffiliatePayouts({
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
  return handleAction("getExportAffiliatePayouts", async () => {
    const org = await getOrgAuth(orgId)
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
export async function createExportAffiliatePayoutsBulk({
  orgId,
  months,
  orderBy,
  orderDir,
  email,
  provider,
}: ExportAffiliatePayoutsBulk): Promise<
  ActionResult<PayoutResult<AffiliatePayout>>
> {
  return handleAction("getExportAffiliatePayoutsBulk", async () => {
    const org = await getOrgAuth(orgId)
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
export async function createAffiliatePayouts({
  orgId,
  affiliateIds,
  isUnpaid,
  months,
  provider,
  items,
}: CreatePayoutInput): Promise<ActionResult<InsertedRef[]>> {
  return handleAction("createAffiliatePayouts", async () => {
    await getOrgAuth(orgId)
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

export async function fetchPayoutHistory(
  orgId: string
): Promise<ActionResult<PayoutRecordRow[]>> {
  return handleAction("fetchPayoutHistory", async () => {
    await getOrgAuth(orgId)
    const rows = await getOrgPayoutHistory(orgId)
    return { ok: true, data: rows }
  })
}

export async function markPayoutAsPaidUnverified(
  orgId: string,
  recordId: string
): Promise<ActionResult<{ updatedInvoices: number }>> {
  return handleAction("markPayoutAsPaidUnverified", async () => {
    await getOrgAuth(orgId)
    const data = await markManualPayoutPaid(orgId, recordId)
    return {
      ok: true,
      data,
      toast: "Marked as paid (unverified)",
    }
  })
}
