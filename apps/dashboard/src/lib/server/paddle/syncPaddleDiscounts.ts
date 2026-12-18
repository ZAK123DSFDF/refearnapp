import "server-only"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { promotionCodes } from "@/db/schema"
import { getCurrencyDecimals } from "@/util/CurrencyDecimal"

// Maps a Paddle discount payload to our promotionCodes columns.
function mapDiscount(d: any) {
  if (!d?.id) return null

  const isPercent = d.type === "percentage"
  // percentage: "10" means 10%. flat / flat_per_seat: minor units ("500" = $5.00)
  const currency = isPercent
    ? "USD"
    : String(d.currency_code ?? "USD")
        .toUpperCase()
        .slice(0, 3)
  const amount = Number(d.amount) || 0
  const discountValue = isPercent
    ? String(amount)
    : String(amount / 10 ** getCurrencyDecimals(currency))

  const expired = d.expires_at
    ? new Date(d.expires_at).getTime() <= Date.now()
    : false

  return {
    code: d.code ? String(d.code) : null,
    externalId: String(d.id),
    isActive:
      d.status === "active" && d.enabled_for_checkout === true && !expired,
    discountType: (isPercent ? "PERCENTAGE" : "FLAT_FEE") as
      | "PERCENTAGE"
      | "FLAT_FEE",
    discountValue,
    currency,
  }
}

/**
 * Creates or updates the promo code row. Never touches the affiliate or the
 * commission settings the organization configured. Safe to redeliver.
 */
export async function upsertPaddleDiscount(orgId: string, discount: any) {
  // Checkout-recovery / API-only discounts are not catalog promo codes
  if (discount?.mode === "custom") return

  const mapped = mapDiscount(discount)
  if (!mapped) return

  if (!mapped.code) {
    // Code removed from a discount we already track: deactivate it
    await db
      .update(promotionCodes)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(promotionCodes.externalId, mapped.externalId),
          eq(promotionCodes.organizationId, orgId)
        )
      )
    return
  }

  await db
    .insert(promotionCodes)
    .values({
      code: mapped.code,
      externalId: mapped.externalId,
      provider: "paddle",
      isActive: mapped.isActive,
      discountType: mapped.discountType,
      discountValue: mapped.discountValue,
      currency: mapped.currency,
      organizationId: orgId,
      commissionValue: "0.00",
      commissionType: "PERCENTAGE",
    })
    .onConflictDoUpdate({
      target: [promotionCodes.externalId, promotionCodes.organizationId],
      set: {
        code: mapped.code,
        isActive: mapped.isActive,
        discountType: mapped.discountType,
        discountValue: mapped.discountValue,
        currency: mapped.currency,
        updatedAt: new Date(),
      },
    })
}
