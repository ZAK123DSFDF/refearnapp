import "server-only"
import { cookies } from "next/headers"
import jwt from "jsonwebtoken"
import { db } from "@/db/drizzle"
import { organization, user } from "@/db/schema"
import { eq } from "drizzle-orm"
import { OrgAuthResult } from "@/lib/types/organization/orgAuth"
import { AppError } from "@/lib/exceptions"

export async function getOrgAuth(orgId: string): Promise<OrgAuthResult> {
  const cookieStore = await cookies()
  const token = cookieStore.get("organizationToken")?.value
  if (!token) throw new AppError({ status: 401, toast: "Unauthorized" })
  const { id: userId } = jwt.decode(token) as { id: string }
  const org = await db
    .select({
      domain: organization.websiteUrl,
      param: organization.referralParam,
      currency: organization.currency,
      minimumPayoutThreshold: organization.minimumPayoutThreshold,
      holdPeriodDays: organization.holdPeriodDays,
      userId: organization.userId,
      email: user.email,
    })
    .from(organization)
    .innerJoin(user, eq(user.id, organization.userId))
    .where(eq(organization.id, orgId))
    .then((r) => r[0])
  if (!org) throw new AppError({ status: 404, toast: "Org not found" })
  if (org.userId !== userId)
    throw new AppError({ status: 403, toast: "Forbidden" })
  return org
}
