import { db } from "@/db/drizzle"
import { affiliate, payoutRecord } from "@/db/schema"
import { and, desc, eq } from "drizzle-orm"
import { PayoutRecordRow } from "@/lib/types/affiliate/affiliateStats"
import { bulkUpdateInvoices } from "@/lib/server/internal/processTransactions"
import { AppError } from "@/lib/exceptions"

export async function getOrgPayoutHistory(
  orgId: string
): Promise<PayoutRecordRow[]> {
  const rows = await db
    .select({
      id: payoutRecord.id,
      refId: payoutRecord.refId,
      affiliateId: payoutRecord.affiliateId,
      affiliateName: affiliate.name,
      affiliateEmail: affiliate.email,
      provider: payoutRecord.provider,
      amount: payoutRecord.amount,
      currency: payoutRecord.currency,
      verificationStatus: payoutRecord.verificationStatus,
      paidAt: payoutRecord.paidAt,
      verifiedAt: payoutRecord.verifiedAt,
      failureReason: payoutRecord.failureReason,
      createdAt: payoutRecord.createdAt,
    })
    .from(payoutRecord)
    .innerJoin(affiliate, eq(affiliate.id, payoutRecord.affiliateId))
    .where(eq(payoutRecord.orgId, orgId))
    .orderBy(desc(payoutRecord.createdAt))
    .limit(200)

  return rows.map((r) => ({
    ...r,
    amount: Number(r.amount),
  }))
}

export async function markManualPayoutPaid(
  orgId: string,
  recordId: string
): Promise<{ updatedInvoices: number }> {
  const record = await db.query.payoutRecord.findFirst({
    where: and(eq(payoutRecord.id, recordId), eq(payoutRecord.orgId, orgId)),
  })

  if (!record) {
    throw new AppError({ status: 404, toast: "Payout record not found" })
  }
  if (record.paidAt) {
    return { updatedInvoices: 0 }
  }
  if (!record.refId) {
    throw new AppError({
      status: 400,
      toast: "Missing payout reference for this record",
    })
  }

  const { rowCount } = await bulkUpdateInvoices([record.refId])
  return { updatedInvoices: rowCount }
}
