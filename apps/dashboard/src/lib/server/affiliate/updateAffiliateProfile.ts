import { db } from "@/db/drizzle"
import { affiliate, affiliatePayoutMethod, PayoutProvider } from "@/db/schema"
import { and, eq } from "drizzle-orm"
import { decodedType } from "@/lib/types/organization/decodedType"

const upsertPayoutEmail = async (
  affiliateId: string,
  provider: PayoutProvider,
  rawEmail: string | undefined
) => {
  if (rawEmail === undefined) return
  const email = rawEmail.trim().toLowerCase()

  if (!email) {
    await db
      .delete(affiliatePayoutMethod)
      .where(
        and(
          eq(affiliatePayoutMethod.affiliateId, affiliateId),
          eq(affiliatePayoutMethod.provider, provider)
        )
      )
    return
  }

  await db
    .insert(affiliatePayoutMethod)
    .values({
      affiliateId,
      provider,
      accountIdentifier: email,
      isDefault: true,
    })
    .onConflictDoUpdate({
      target: [affiliatePayoutMethod.affiliateId, affiliatePayoutMethod.provider],
      set: {
        accountIdentifier: email,
        updatedAt: new Date(),
      },
    })
}

export const updateAffiliateProfileAction = async (
  decoded: decodedType,
  data: { name?: string; paypalEmail?: string; tremendousEmail?: string }
) => {
  if (data.name) {
    await db
      .update(affiliate)
      .set({ name: data.name })
      .where(eq(affiliate.id, decoded.id))
  }

  if (data.paypalEmail !== undefined) {
    await upsertPayoutEmail(decoded.id, "paypal", data.paypalEmail)
  }

  if (data.tremendousEmail !== undefined) {
    await upsertPayoutEmail(decoded.id, "tremendous", data.tremendousEmail)
  }
}
