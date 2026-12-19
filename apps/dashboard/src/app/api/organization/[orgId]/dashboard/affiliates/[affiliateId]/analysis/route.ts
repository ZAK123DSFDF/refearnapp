import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { getAffiliateFraudAnalysis } from "@/lib/server/affiliate/getAffiliateFraudAnalysis"

export const GET = handleRoute(
  "Get Affiliate Fraud Analysis",
  async (
    _req,
    { orgId, affiliateId }: { orgId: string; affiliateId: string }
  ) => {
    await getOrgAuth(orgId)
    const data = await getAffiliateFraudAnalysis(orgId, affiliateId)
    return NextResponse.json({ ok: true, data })
  }
)
