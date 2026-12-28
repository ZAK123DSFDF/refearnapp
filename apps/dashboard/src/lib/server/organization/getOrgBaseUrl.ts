import { db } from "@/db/drizzle"
import { and, eq } from "drizzle-orm"
import { websiteDomain } from "@/db/schema"
import { AppError } from "@/lib/exceptions"

export const getPrimaryActiveDomain = async (
  orgId: string
): Promise<string | null> => {
  const activeDomain = await db
    .select({ domainName: websiteDomain.domainName })
    .from(websiteDomain)
    .where(
      and(
        eq(websiteDomain.orgId, orgId),
        eq(websiteDomain.isPrimary, true),
        eq(websiteDomain.isActive, true)
      )
    )
    .limit(1)
    .then((r) => r[0] ?? null)

  return activeDomain?.domainName ?? null
}

export const getOrgBaseUrl = async (orgId: string) => {
  const activeDomain = await db.query.websiteDomain.findFirst({
    where: and(
      eq(websiteDomain.orgId, orgId),
      eq(websiteDomain.isPrimary, true),
      eq(websiteDomain.isActive, true)
    ),
  })

  if (!activeDomain) {
    throw new AppError({
      status: 500,
      error: "domain not found for organization",
      toast: "domain not found for organization",
    })
  }

  return `https://${activeDomain.domainName}`
}
