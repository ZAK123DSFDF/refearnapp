import React from "react"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import PayoutTable from "@/components/pages/Dashboard/Payouts/PayoutTable"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { requireOrganizationWithOrg } from "@/lib/server/auth/authGuards"
import { Metadata } from "next"
import { buildMetadata } from "@/util/BuildMetadata"
import { getEffectivePayoutProviders } from "@/lib/server/organization/getEffectivePayoutProviders"
export async function generateMetadata({
  params,
}: OrgIdProps): Promise<Metadata> {
  const orgId = await getValidatedOrgFromParams({ params })

  return buildMetadata({
    title: "RefearnApp | Payout Page",
    description: "Payout Page",
    url: `https://refearnapp.com/organization/${orgId}/dashboard/payout`,
    indexable: false,
  })
}
const payoutPage = async ({ params }: OrgIdProps) => {
  const orgId = await getValidatedOrgFromParams({ params })
  await requireOrganizationWithOrg(orgId)
  const effectiveProviders = await getEffectivePayoutProviders(orgId)
  return (
    <>
      <PayoutTable
        affiliate={false}
        orgId={orgId}
        enabledProviders={effectiveProviders}
      />
    </>
  )
}
export default payoutPage
