import { db } from "@/db/drizzle"
import {
  payoutRecord,
  payoutReference,
  payoutReferencePeriods,
} from "@/db/schema"
import { customAlphabet } from "nanoid"
import { InsertedRef } from "@/lib/types/organization/insertedRef"
import { CreatePayoutInput } from "@/lib/types/organization/createPayoutInput"

const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
const generateRefId = customAlphabet(alphabet, 8)

export async function createOrganizationAffiliatePayout({
  orgId,
  affiliateIds,
  isUnpaid,
  months,
  provider,
  items,
}: CreatePayoutInput): Promise<InsertedRef[]> {
  if (affiliateIds.length === 0) return []

  const itemMap = new Map(items?.map((item) => [item.affiliateId, item]) ?? [])

  const insertedRefs: { affiliateId: string; refId: string }[] =
    affiliateIds.map((affiliateId) => ({
      affiliateId,
      refId: generateRefId(),
    }))

  await db.transaction(async (tx) => {
    await tx.insert(payoutReference).values(
      insertedRefs.map((r) => ({
        refId: r.refId,
        orgId,
        affiliateId: r.affiliateId,
        isUnpaid,
        createdAt: new Date(),
      }))
    )

    if (months.length > 0) {
      const periodsData = insertedRefs.flatMap((r) =>
        months.map((m) => ({
          refId: r.refId,
          year: m.year,
          month: m.month ?? 0,
        }))
      )
      await tx.insert(payoutReferencePeriods).values(periodsData)
    }

    await tx.insert(payoutRecord).values(
      insertedRefs.map((r) => {
        const item = itemMap.get(r.affiliateId)
        return {
          refId: r.refId,
          orgId,
          affiliateId: r.affiliateId,
          provider,
          amount: (item?.amount ?? 0).toFixed(2),
          currency: item?.currency ?? "USD",
          verificationStatus: "unverified" as const,
        }
      })
    )
  })

  return insertedRefs
}
