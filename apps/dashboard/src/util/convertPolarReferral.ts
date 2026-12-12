import { db } from "@/db/drizzle"
import { referrals } from "@/db/schema"
import { eq } from "drizzle-orm"

export async function convertPolarReferral({
  email,
  customerId,
  affiliateId,
  organizationId,
  affiliateLinkId,
  promotionCodeId,
  amount,
  commission,
}: {
  email: string | null | undefined
  customerId: string
  affiliateId: string
  organizationId: string
  affiliateLinkId: string | null
  promotionCodeId: string | null
  amount: string
  commission: number
}) {
  try {
    const finalEmail = (email || `${customerId}@polar.sh`).toLowerCase()

    const referralToUpdate = await db.query.referrals.findFirst({
      where: (t, { eq, and, isNull }) =>
        and(
          eq(t.signupEmail, finalEmail),
          eq(t.affiliateId, affiliateId),
          isNull(t.convertedAt)
        ),
    })

    if (referralToUpdate) {
      await db
        .update(referrals)
        .set({
          convertedAt: new Date(),
          affiliateLinkId: referralToUpdate.affiliateLinkId ?? affiliateLinkId,
          promotionCodeId: promotionCodeId ?? referralToUpdate.promotionCodeId,
          totalRevenue: amount,
          commissionEarned: commission.toString(),
          updatedAt: new Date(),
        })
        .where(eq(referrals.id, referralToUpdate.id))
    } else {
      await db.insert(referrals).values({
        organizationId,
        affiliateId,
        affiliateLinkId,
        promotionCodeId,
        signupEmail: finalEmail,
        convertedAt: new Date(),
        totalRevenue: amount,
        commissionEarned: commission.toString(),
      })
    }
  } catch (e) {
    console.error("Failed to convert Polar referral:", e)
  }
}
