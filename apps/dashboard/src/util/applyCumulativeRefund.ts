import { and, eq, gte, sql } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { affiliateInvoice } from "@/db/schema"

type InvoiceRow = typeof affiliateInvoice.$inferSelect

/**
 * Providers report refunds as a CUMULATIVE total, so the new commission is
 * always derived from the commission the sale originally earned, never from
 * the already-reduced value. The original is pinned on the first refund.
 *
 * The WHERE guard means a refund can only lower the commission, so a late or
 * out-of-order delivery of an older (smaller) cumulative total is ignored.
 */
export async function applyCumulativeRefund(
  invoice: InvoiceRow,
  refundRatio: number
) {
  const ratio = Math.min(1, Math.max(0, refundRatio))
  if (!(ratio > 0)) return

  const original = parseFloat(
    invoice.originalCommission ?? invoice.commission ?? "0"
  )
  const newCommission = Math.max(0, original * (1 - ratio))
  const paid = parseFloat(invoice.paidAmount || "0")
  const unpaid = Math.max(0, newCommission - paid)
  const isFullRefund = ratio >= 0.999

  await db
    .update(affiliateInvoice)
    .set({
      // SET sees the OLD row, so this pins the pristine commission once
      originalCommission: sql`COALESCE(${affiliateInvoice.originalCommission}, ${affiliateInvoice.commission})`,
      commission: newCommission.toFixed(2),
      unpaidAmount: unpaid.toFixed(2),
      refundedAt: isFullRefund ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(affiliateInvoice.id, invoice.id),
        gte(affiliateInvoice.commission, newCommission.toFixed(2))
      )
    )
}
