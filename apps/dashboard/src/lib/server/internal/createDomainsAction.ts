import { mapDomainType } from "@/util/MapDomainType"
import { db } from "@/db/drizzle"
import { websiteDomain } from "@/db/schema"
import { CreateDomainType } from "@/lib/types/internal/createDomainType"
import { addDomainToVercel } from "@/lib/server/internal/manageVercelDomain"
import { and, eq, ne } from "drizzle-orm"
import { isReservedDomain } from "@/lib/constants/domains"
import { AppError } from "@/lib/exceptions"

export async function createDomainsAction({
  orgId,
  domain,
  domainType,
}: CreateDomainType): Promise<void> {
  const normalized = domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
  if (isReservedDomain(normalized)) {
    throw new AppError({
      ok: false,
      toast:
        "This domain is reserved for system use. Please choose a different subdomain.",
    })
  }
  const mapped = mapDomainType(domainType)
  const finalDomain = mapped.finalDomain(normalized)
  if (mapped.type === "DEFAULT") {
    await db.insert(websiteDomain).values({
      orgId,
      domainName: finalDomain,
      type: mapped.type,
      dnsStatus: mapped.dnsStatus,
      isVerified: mapped.isVerified,
      isActive: true,
      isPrimary: false,
      isRedirect: false,
    })
    return
  }
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"
  if (!isSelfHosted) {
    const existingCustomDomains = await db
      .select()
      .from(websiteDomain)
      .where(
        and(eq(websiteDomain.orgId, orgId), ne(websiteDomain.type, "DEFAULT"))
      )

    if (existingCustomDomains.length >= 1) {
      throw new AppError({
        ok: false,
        toast:
          "You can only connect one custom domain per organization in the Cloud version.",
      })
    }
  }
  if (!isSelfHosted) {
    await addDomainToVercel(finalDomain)
  }
  await db.insert(websiteDomain).values({
    orgId,
    domainName: finalDomain,
    type: mapped.type,
    dnsStatus: mapped.dnsStatus,
    isVerified: mapped.isVerified,
    isActive: false,
    isPrimary: false,
    isRedirect: false,
  })
}
