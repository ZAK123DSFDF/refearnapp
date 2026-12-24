import React from "react"
import { OrgIdProps } from "@/lib/types/organization/orgId"
import PayoutTable from "@/components/pages/Dashboard/Payouts/PayoutTable"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { requireOrganizationWithOrg } from "@/lib/server/auth/authGuards"
import { Metadata } from "next"
import { buildMetadata } from "@/util/BuildMetadata"
import { db } from "@/db/drizzle"
import { organization } from "@/db/schema"
import { eq } from "drizzle-orm"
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
  const orgPayoutConfig = await db.query.organization.findFirst({
    where: eq(organization.id, orgId),
    columns: { enabledPayoutProviders: true, currency: true },
  })
  return (
    <>
      <PayoutTable
        affiliate={false}
        orgId={orgId}
        enabledProviders={
          orgPayoutConfig?.enabledPayoutProviders ?? ["tremendous"]
        }
      />
    </>
  )
}
export default payoutPage
