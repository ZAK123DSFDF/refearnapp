import { db } from "@/db/drizzle"
import { affiliate, payoutBatch, payoutRecord } from "@/db/schema"
import { desc, eq } from "drizzle-orm"
import {
  PayoutBatchGroup,
  PayoutRecordRow,
} from "@/lib/types/affiliate/affiliateStats"

function summarizeGroup(
  base: Pick<
    PayoutBatchGroup,
    "id" | "provider" | "totalAmount" | "currency" | "createdAt"
  >,
  records: PayoutRecordRow[]
): PayoutBatchGroup {
  let paidCount = 0
  let pendingCount = 0
  let failedCount = 0

  for (const r of records) {
    if (r.verificationStatus === "failed") failedCount++
    else if (r.paidAt) paidCount++
    else pendingCount++
  }

  return {
    ...base,
    itemCount: records.length,
    paidCount,
    pendingCount,
    failedCount,
    records,
  }
}

export async function getOrgPayoutBatches(
  orgId: string
): Promise<PayoutBatchGroup[]> {
  const [batches, rawRecords] = await Promise.all([
    db
      .select()
      .from(payoutBatch)
      .where(eq(payoutBatch.orgId, orgId))
      .orderBy(desc(payoutBatch.createdAt))
      .limit(100),
    db
      .select({
        id: payoutRecord.id,
        batchId: payoutRecord.batchId,
        refId: payoutRecord.refId,
        externalRewardId: payoutRecord.externalRewardId,
        externalOrderId: payoutRecord.externalOrderId,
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
      .limit(1000),
  ])

  const byBatch = new Map<string, PayoutRecordRow[]>()
  for (const r of rawRecords) {
    if (!r.batchId) continue
    const list = byBatch.get(r.batchId) ?? []
    list.push({
      ...r,
      amount: Number(r.amount),
    })
    byBatch.set(r.batchId, list)
  }

  return batches.map((b) =>
    summarizeGroup(
      {
        id: b.id,
        provider: b.provider,
        totalAmount: Number(b.totalAmount),
        currency: b.currency,
        createdAt: b.createdAt,
      },
      byBatch.get(b.id) ?? []
    )
  )
}
