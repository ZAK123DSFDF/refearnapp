import { affiliatePayoutMethod, PayoutProvider } from "@/db/schema"
import { and, eq } from "drizzle-orm"
import { decodedType } from "@/lib/types/organization/decodedType"
import { db } from "@/db/drizzle"

export const getPayoutEmailMethod = async (
  decoded: decodedType,
  provider: PayoutProvider = "paypal"
) => {
  return db.query.affiliatePayoutMethod.findFirst({
    where: and(
      eq(affiliatePayoutMethod.affiliateId, decoded.id),
      eq(affiliatePayoutMethod.provider, provider)
    ),
  })
}

export const getAllPayoutEmailMethods = async (affiliateId: string) => {
  const rows = await db
    .select({
      provider: affiliatePayoutMethod.provider,
      accountIdentifier: affiliatePayoutMethod.accountIdentifier,
    })
    .from(affiliatePayoutMethod)
    .where(eq(affiliatePayoutMethod.affiliateId, affiliateId))

  return {
    paypalEmail:
      rows.find((r) => r.provider === "paypal")?.accountIdentifier ?? null,
    tremendousEmail:
      rows.find((r) => r.provider === "tremendous")?.accountIdentifier ?? null,
  }
}
