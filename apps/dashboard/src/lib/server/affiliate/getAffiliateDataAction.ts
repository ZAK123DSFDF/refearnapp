import { db } from "@/db/drizzle"
import { eq } from "drizzle-orm"
import { affiliate, organization, PayoutProvider } from "@/db/schema"
import { decodedType } from "@/lib/types/organization/decodedType"
import { getAllPayoutEmailMethods } from "@/lib/server/organization/getPayoutEmailMethod"
import { AppError } from "@/lib/exceptions"

export const getAffiliateDataAction = async (decoded: decodedType) => {
  const affiliateData = await db.query.affiliate.findFirst({
    where: eq(affiliate.id, decoded.id),
  })

  if (!affiliateData) {
    throw new AppError({
      status: 404,
      error: "User not found",
      toast: "Your account could not be found.",
    })
  }

  const [payoutEmails, org] = await Promise.all([
    getAllPayoutEmailMethods(decoded.id),
    db.query.organization.findFirst({
      where: eq(organization.id, decoded.orgId),
      columns: { enabledPayoutProviders: true },
    }),
  ])

  return {
    ...affiliateData,
    paypalEmail: payoutEmails.paypalEmail,
    tremendousEmail: payoutEmails.tremendousEmail,
    enabledPayoutProviders: (org?.enabledPayoutProviders ?? [
      "tremendous",
    ]) as PayoutProvider[],
  }
}
