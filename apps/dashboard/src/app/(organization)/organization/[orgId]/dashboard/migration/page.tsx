import React from "react"
import type { Metadata } from "next"
import type { OrgIdProps } from "@/lib/types/organization/orgId"
import { getValidatedOrgFromParams } from "@/util/getValidatedOrgFromParams"
import { requireOrganizationWithOrg } from "@/lib/server/auth/authGuards"
import { buildMetadata } from "@/util/BuildMetadata"
import { getMigrationDomainContext } from "@/lib/server/migration/getMigrationDomainContext"
import { MigrationClient } from "@/components/pages/Dashboard/migration/MigrationClient"

export async function generateMetadata({
  params,
}: OrgIdProps): Promise<Metadata> {
  const orgId = await getValidatedOrgFromParams({ params })

  return buildMetadata({
    title: "RefearnApp | Migration",
    description: "Migrate affiliates, referrals, commissions, and payouts.",
    url: `https://refearnapp.com/organization/${orgId}/dashboard/migration`,
    indexable: false,
  })
}

export default async function MigrationPage({ params }: OrgIdProps) {
  const orgId = await getValidatedOrgFromParams({ params })
  await requireOrganizationWithOrg(orgId)
  const domainContext = await getMigrationDomainContext(orgId)

  return <MigrationClient orgId={orgId} domainContext={domainContext} />
}
