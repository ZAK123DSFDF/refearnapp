import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  affiliateInvoice,
  affiliateLink,
  promotionCodes,
} from "@/db/schema"
import { AppError } from "@/lib/exceptions"

export async function updateInvoiceStatusService({
  orgId,
  invoiceId,
  status,
}: {
  orgId: string
  invoiceId: string
  status: "approved" | "rejected"
}) {
  const [inv] = await db
    .select({
      id: affiliateInvoice.id,
      linkOrgId: affiliateLink.organizationId,
      promoOrgId: promotionCodes.organizationId,
    })
    .from(affiliateInvoice)
    .leftJoin(
      affiliateLink,
      eq(affiliateInvoice.affiliateLinkId, affiliateLink.id)
    )
    .leftJoin(
      promotionCodes,
      eq(affiliateInvoice.promotionCodeId, promotionCodes.id)
    )
    .where(eq(affiliateInvoice.id, invoiceId))
    .limit(1)

  const resolvedOrgId = inv?.linkOrgId ?? inv?.promoOrgId
  if (!inv || resolvedOrgId !== orgId) {
    throw new AppError({
      status: 404,
      error: "INVOICE_NOT_FOUND",
      toast: "Invoice not found",
    })
  }

  const [updated] = await db
    .update(affiliateInvoice)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(affiliateInvoice.id, invoiceId)))
    .returning()

  return updated
}
