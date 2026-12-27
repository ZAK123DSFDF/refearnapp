import { sql, inArray, eq, and, or, isNull, lte, notInArray } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  affiliateLink,
  Currency,
  PaidInvoiceSnapshot,
  payoutBatch,
  payoutRecord,
  payoutReference,
  payoutReferencePeriods,
  promotionCodes,
} from "@/db/schema"
import pLimit from "p-limit"

export interface Transaction {
  Unique_Identifier: string
  Recipient: string
  Status: string
  Amount: number
  Transaction_ID?: string
  Currency?: string
}

export interface ProcessPaypalOptions {
  orgId?: string | null
  orderId?: string | null
}

const PAYPAL_FAILED_STATUSES = new Set([
  "failed",
  "denied",
  "blocked",
  "returned",
  "refunded",
  "reversed",
  "canceled",
  "cancelled",
])

const isCompletedStatus = (status: string) =>
  status.trim().toLowerCase() === "completed"

const isFailedStatus = (status: string) =>
  PAYPAL_FAILED_STATUSES.has(status.trim().toLowerCase())

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export async function markRefInvoicesPaidWithSnapshot(
  tx: DbTx,
  refId: string
): Promise<PaidInvoiceSnapshot[]> {
  const payoutDetails = await tx
    .select({
      affiliateId: payoutReference.affiliateId,
      month: payoutReferencePeriods.month,
      year: payoutReferencePeriods.year,
    })
    .from(payoutReference)
    .leftJoin(
      payoutReferencePeriods,
      eq(payoutReference.refId, payoutReferencePeriods.refId)
    )
    .where(eq(payoutReference.refId, refId))

  if (payoutDetails.length === 0) return []

  const affiliateIds = payoutDetails.map((p) => p.affiliateId)
  const [links, codes] = await Promise.all([
    tx
      .select({ id: affiliateLink.id })
      .from(affiliateLink)
      .where(inArray(affiliateLink.affiliateId, affiliateIds)),
    tx
      .select({ id: promotionCodes.id })
      .from(promotionCodes)
      .where(inArray(promotionCodes.affiliateId, affiliateIds)),
  ])

  const linkIds = links.map((l) => l.id)
  const codeIds = codes.map((c) => c.id)
  if (linkIds.length === 0 && codeIds.length === 0) return []

  const whereClause = and(
    sql`${affiliateInvoice.unpaidAmount} > 0`,
    isNull(affiliateInvoice.refundedAt),
    notInArray(affiliateInvoice.status, ["flagged", "rejected"]),
    or(
      isNull(affiliateInvoice.holdUntil),
      lte(affiliateInvoice.holdUntil, new Date())
    ),
    or(
      linkIds.length > 0
        ? inArray(affiliateInvoice.affiliateLinkId, linkIds)
        : undefined,
      codeIds.length > 0
        ? inArray(affiliateInvoice.promotionCodeId, codeIds)
        : undefined
    ),
    or(
      ...payoutDetails.map((p) => {
        if (!p.year) return sql`TRUE`
        const yearMatch = eq(
          sql`EXTRACT(YEAR FROM ${affiliateInvoice.createdAt})`,
          p.year
        )
        const monthMatch =
          p.month && p.month !== 0
            ? eq(
                sql`EXTRACT(MONTH FROM ${affiliateInvoice.createdAt})`,
                p.month
              )
            : sql`TRUE`
        return and(yearMatch, monthMatch)
      })
    )
  )

  // Capture exact unpaid amounts & previous statuses before updating
  const targets = await tx
    .select({
      id: affiliateInvoice.id,
      unpaidAmount: affiliateInvoice.unpaidAmount,
      status: affiliateInvoice.status,
    })
    .from(affiliateInvoice)
    .where(whereClause)

  if (targets.length === 0) return []

  const targetIds = targets.map((t) => t.id)
  await tx
    .update(affiliateInvoice)
    .set({
      paidAmount: sql`${affiliateInvoice.paidAmount} + ${affiliateInvoice.unpaidAmount}`,
      unpaidAmount: "0.00",
      status: "paid",
      updatedAt: new Date(),
    })
    .where(inArray(affiliateInvoice.id, targetIds))

  return targets.map((t) => ({
    invoiceId: t.id,
    amount: t.unpaidAmount,
    previousStatus: t.status,
  }))
}

// Bulk update invoices for given payout refs
export async function bulkUpdateInvoices(refIds: string[]) {
  if (refIds.length === 0) return { rowCount: 0 }

  return await db.transaction(async (tx) => {
    let rowCount = 0
    const now = new Date()

    for (const refId of refIds) {
      const snapshot = await markRefInvoicesPaidWithSnapshot(tx, refId)
      rowCount += snapshot.length

      await tx
        .update(payoutRecord)
        .set({
          paidAt: now,
          paidInvoiceSnapshot: snapshot,
          updatedAt: now,
        })
        .where(and(eq(payoutRecord.refId, refId), isNull(payoutRecord.paidAt)))
    }

    return { rowCount }
  })
}

// Process transactions from PayPal
export async function processTransactions(
  transactions: Transaction[],
  opts?: ProcessPaypalOptions
) {
  if (transactions.length === 0) {
    console.log("No transactions to process.")
    return { recorded: 0, paid: 0, failed: 0, pending: 0, skipped: 0 }
  }

  // Keep existing fast invoice-only behavior for callers without orgId/Transaction_ID (e.g. legacy tests)
  const completed = transactions.filter((tx) => isCompletedStatus(tx.Status))
  const hasBatchMetadata = Boolean(
    opts?.orgId || transactions.some((t) => t.Transaction_ID)
  )

  if (!hasBatchMetadata) {
    if (completed.length === 0)
      return { recorded: 0, paid: 0, failed: 0, pending: 0, skipped: 0 }
    const refIds = completed.map((tx) => tx.Unique_Identifier)
    const THRESHOLD = 5000
    if (refIds.length <= THRESHOLD) {
      await bulkUpdateInvoices(refIds)
    } else {
      const limit = pLimit(20)
      const chunks: string[][] = []
      for (let i = 0; i < refIds.length; i += 2000) {
        chunks.push(refIds.slice(i, i + 2000))
      }
      await Promise.all(
        chunks.map((chunk) => limit(() => bulkUpdateInvoices(chunk)))
      )
    }
    return {
      recorded: 0,
      paid: completed.length,
      failed: 0,
      pending: 0,
      skipped: 0,
    }
  }

  // Full PayPal batch recording into payout_batch + payout_record
  return db.transaction(async (tx) => {
    const refIds = Array.from(
      new Set(transactions.map((t) => t.Unique_Identifier).filter(Boolean))
    )
    const refRows =
      refIds.length > 0
        ? await tx
            .select()
            .from(payoutReference)
            .where(inArray(payoutReference.refId, refIds))
        : []
    const refMap = new Map(refRows.map((r) => [r.refId, r]))

    const txIds = Array.from(
      new Set(
        transactions
          .map((t) => t.Transaction_ID)
          .filter((v): v is string => Boolean(v))
      )
    )
    const existingRows =
      txIds.length > 0
        ? await tx
            .select()
            .from(payoutRecord)
            .where(inArray(payoutRecord.externalRewardId, txIds))
        : []
    const existingByTxId = new Map(
      existingRows
        .filter((r) => r.externalRewardId)
        .map((r) => [r.externalRewardId!, r])
    )

    const now = new Date()
    let batchId: string | null = null
    let recorded = 0
    let paid = 0
    let failed = 0
    let pending = 0
    let skipped = 0

    const ensureBatch = async (orgId: string, currency: string) => {
      if (batchId) return batchId
      const total = transactions.reduce(
        (s, t) => s + (Number(t.Amount) || 0),
        0
      )
      const [batch] = await tx
        .insert(payoutBatch)
        .values({
          orgId,
          provider: "paypal",
          totalAmount: total.toFixed(2),
          currency: (currency || "USD") as Currency,
          itemCount: 0,
        })
        .returning({ id: payoutBatch.id })
      batchId = batch.id
      return batchId
    }

    for (const row of transactions) {
      const ref = refMap.get(row.Unique_Identifier)
      const rowOrgId = opts?.orgId ?? ref?.orgId
      if (!ref || !rowOrgId) {
        skipped++
        continue
      }

      const rowCompleted = isCompletedStatus(row.Status)
      const rowFailed = isFailedStatus(row.Status)
      const txId = row.Transaction_ID?.trim() || null
      const existing = txId ? existingByTxId.get(txId) : undefined

      if (existing) {
        // Already finalized as paid → skip idempotently
        if (existing.paidAt) {
          skipped++
          continue
        }
        // Upgrade previously Unclaimed/Pending record when PayPal reports Completed or Failed
        if (rowCompleted) {
          const snapshot = await markRefInvoicesPaidWithSnapshot(tx, ref.refId)
          await tx
            .update(payoutRecord)
            .set({
              paidAt: now,
              verificationStatus: "unverified",
              failureReason: null,
              paidInvoiceSnapshot: snapshot,
              updatedAt: now,
            })
            .where(eq(payoutRecord.id, existing.id))
          paid++
          continue
        }
        if (rowFailed && existing.verificationStatus !== "failed") {
          await tx
            .update(payoutRecord)
            .set({
              verificationStatus: "failed",
              failureReason: row.Status,
              updatedAt: now,
            })
            .where(eq(payoutRecord.id, existing.id))
          failed++
          continue
        }
        skipped++
        continue
      }

      const rowCurrency = row.Currency || ref.currency || "USD"
      const activeBatchId = await ensureBatch(rowOrgId, rowCurrency)
      const snapshot = rowCompleted
        ? await markRefInvoicesPaidWithSnapshot(tx, ref.refId)
        : []

      await tx.insert(payoutRecord).values({
        batchId: activeBatchId,
        refId: ref.refId,
        orgId: rowOrgId,
        affiliateId: ref.affiliateId,
        provider: "paypal",
        amount: (Number(row.Amount) || 0).toFixed(2),
        currency: rowCurrency as Currency,
        verificationStatus: rowFailed ? "failed" : "unverified",
        externalRewardId: txId,
        externalOrderId: opts?.orderId ?? null,
        paidAt: rowCompleted ? now : null,
        failureReason: rowCompleted ? null : row.Status,
        paidInvoiceSnapshot: rowCompleted ? snapshot : null,
      })

      recorded++
      if (rowCompleted) paid++
      else if (rowFailed) failed++
      else pending++
    }

    if (batchId) {
      await tx
        .update(payoutBatch)
        .set({ itemCount: recorded })
        .where(eq(payoutBatch.id, batchId))
    }

    return { recorded, paid, failed, pending, skipped }
  })
}
