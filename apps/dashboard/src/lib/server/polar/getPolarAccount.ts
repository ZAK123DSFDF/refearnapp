import { db } from "@/db/drizzle"
import { organizationPolarAccount } from "@/db/schema"
import { eq } from "drizzle-orm"

export const getPolarAccount = async (orgId: string) => {
  const [account] = await db
    .select()
    .from(organizationPolarAccount)
    .where(eq(organizationPolarAccount.orgId, orgId))
    .limit(1)

  return account ?? null
}
