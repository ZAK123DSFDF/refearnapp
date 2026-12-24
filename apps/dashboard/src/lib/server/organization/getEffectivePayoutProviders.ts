import "server-only"
import { db } from "@/db/drizzle"
import {
  affiliate,
  affiliatePayoutMethod,
  organization,
  PayoutProvider,
} from "@/db/schema"
import { and, eq, sql } from "drizzle-orm"

export async function getEffectivePayoutProviders(
  orgId: string
): Promise<PayoutProvider[]> {
  const [orgConfig, existingMethods] = await Promise.all([
    db.query.organization.findFirst({
      where: eq(organization.id, orgId),
      columns: { enabledPayoutProviders: true },
    }),
    db
      .selectDistinct({ provider: affiliatePayoutMethod.provider })
      .from(affiliatePayoutMethod)
      .innerJoin(
        affiliate,
        eq(affiliate.id, affiliatePayoutMethod.affiliateId)
      )
      .where(
        and(
          eq(affiliate.organizationId, orgId),
          eq(affiliate.status, "active"),
          sql`TRIM(${affiliatePayoutMethod.accountIdentifier}) <> ''`
        )
      ),
  ])

  const enabled = orgConfig?.enabledPayoutProviders ?? ["tremendous"]
  const activeFromAffiliates = existingMethods.map((r) => r.provider)

  const merged = Array.from(
    new Set<PayoutProvider>([...enabled, ...activeFromAffiliates])
  )

  return merged.length > 0 ? merged : ["tremendous"]
}
