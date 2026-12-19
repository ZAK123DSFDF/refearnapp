"use server"
import { handleAction } from "@/lib/handleAction"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { inviteAffiliateService } from "@/lib/server/internal/inviteAffiliateService"
import { updateAffiliateStatusService } from "@/services/updateAffiliateStatusService"
import {
  broadcastAffiliateService,
  BroadcastPayload,
} from "@/lib/server/internal/broadcastAffiliateService"
import { AffiliateStatus } from "@/db/schema"
import { updateInvoiceStatusService } from "@/services/updateInvoiceStatusService"

export const inviteTeamAffiliateAction = async (data: {
  email: string
  message: string
  orgId: string
}) => {
  return handleAction("inviteTeamAffiliateAction", async () => {
    await getTeamAuthAction(data.orgId)
    await inviteAffiliateService(data)
    return { ok: true, toast: "Affiliate invited successfully!" }
  })
}

export const broadcastTeamAffiliateUpdate = async (
  payload: BroadcastPayload
) => {
  return handleAction("Broadcast Team Affiliate Update", async () => {
    await getTeamAuthAction(payload.orgId)
    const count = await broadcastAffiliateService(payload)
    return {
      ok: true,
      toast: `Update sent to ${count} affiliate(s)!`,
    }
  })
}

export const updateTeamAffiliateStatusAction = async (data: {
  orgId: string
  affiliateId: string
  status: AffiliateStatus
}) => {
  return handleAction("updateTeamAffiliateStatusAction", async () => {
    await getTeamAuthAction(data.orgId)
    await updateAffiliateStatusService(data)
    return { ok: true, toast: `Affiliate status updated to ${data.status}!` }
  })
}

export const updateTeamInvoiceStatusAction = async (data: {
  orgId: string
  invoiceId: string
  status: "approved" | "rejected"
}) => {
  return handleAction("updateTeamInvoiceStatusAction", async () => {
    await getTeamAuthAction(data.orgId)
    await updateInvoiceStatusService(data)
    return { ok: true, toast: `Invoice marked as ${data.status}!` }
  })
}
