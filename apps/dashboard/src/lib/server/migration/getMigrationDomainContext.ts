import "server-only"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organization, websiteDomain } from "@/db/schema"
import { AppError } from "@/lib/exceptions"
import type { MigrationDomainContext } from "@/lib/types/migration"

export async function getMigrationDomainContext(
  orgId: string
): Promise<MigrationDomainContext> {
  const [org, domains] = await Promise.all([
    db.query.organization.findFirst({
      where: eq(organization.id, orgId),
      columns: {
        id: true,
        name: true,
        websiteUrl: true,
        referralParam: true,
      },
    }),
    db
      .select({
        id: websiteDomain.id,
        domainName: websiteDomain.domainName,
        type: websiteDomain.type,
        isPrimary: websiteDomain.isPrimary,
        isActive: websiteDomain.isActive,
        isVerified: websiteDomain.isVerified,
        dnsStatus: websiteDomain.dnsStatus,
      })
      .from(websiteDomain)
      .where(eq(websiteDomain.orgId, orgId)),
  ])

  if (!org) {
    throw new AppError({
      status: 404,
      error: "Organization not found",
      toast: "Organization not found",
    })
  }

  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  const appDomain = process.env.NEXT_PUBLIC_APP_DOMAIN || "refearnapp.com"
  const baseUrl = (
    process.env.NEXT_PUBLIC_BASE_URL || `https://${appDomain}`
  ).replace(/\/$/, "")

  const primaryRow = domains.find((d) => d.isPrimary && d.isActive) ?? null
  const trackingWorkerBaseUrl = primaryRow
    ? `https://${primaryRow.domainName}`
    : baseUrl
  const trackingScriptUrl = `${trackingWorkerBaseUrl}/affiliateTrackingJavascript.js`
  const affiliatePortalUrl = primaryRow
    ? `https://${primaryRow.domainName}/signup`
    : `${baseUrl}/affiliate/${org.id}/signup`

  return {
    orgId: org.id,
    orgName: org.name,
    websiteUrl: org.websiteUrl,
    referralParam: org.referralParam || "via",
    isSelfHosted,
    appDomain,
    baseUrl,
    trackingScriptUrl,
    trackingWorkerBaseUrl,
    vpsIp: process.env.NEXT_PUBLIC_VPS_IP || "YOUR_VPS_IP",
    cnameTarget: process.env.NEXT_PUBLIC_CNAME_TARGET || appDomain,
    domains,
    primaryDomain: primaryRow?.domainName ?? null,
    affiliatePortalUrl,
  }
}
