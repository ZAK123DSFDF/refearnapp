import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { getAffiliateFraudAnalysis } from "@/lib/server/affiliate/getAffiliateFraudAnalysis"

export const GET = handleRoute(
  "Get Team Affiliate Fraud Analysis",
  async (
    _req,
    { orgId, affiliateId }: { orgId: string; affiliateId: string }
  ) => {
    await getTeamAuthAction(orgId)
    const data = await getAffiliateFraudAnalysis(orgId, affiliateId)
    return NextResponse.json({ ok: true, data })
  }
)
