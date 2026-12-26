import "server-only"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { promotionCodes } from "@/db/schema"
import { getCurrencyDecimals } from "@/util/CurrencyDecimal"
import { convertToUSD } from "@/util/CurrencyConvert"
import { polarFetch } from "@/lib/server/polar/polarApi"

// Maps a Polar discount (raw snake_case payload) to our promotionCodes columns.
// Returns null for discounts without a code: those can't be used as affiliate promo codes.
async function mapDiscount(d: any) {
  if (!d?.id || !d.code) return null

  const now = Date.now()
  const ended = d.ends_at ? new Date(d.ends_at).getTime() <= now : false
  const soldOut =
    d.max_redemptions != null && (d.redemptions_count ?? 0) >= d.max_redemptions

  let discountType: "PERCENTAGE" | "FLAT_FEE"
  let discountValue: string

  if (d.type === "percentage") {
    discountType = "PERCENTAGE"
    // 1000 basis points = 10%
    discountValue = String((Number(d.basis_points) || 0) / 100)
  } else {
    discountType = "FLAT_FEE"
    // `amounts` is { usd: 500, eur: 450 }; `amount` + `currency` are deprecated
    const amounts =
      d.amounts && typeof d.amounts === "object" ? d.amounts : null
    const cur: string = amounts
      ? "usd" in amounts
        ? "usd"
        : (Object.keys(amounts)[0] ?? "usd")
      : (d.currency ?? "usd")
    const minor = Number(amounts ? amounts[cur] : d.amount) || 0
    const sourceCurrency = cur.toUpperCase().slice(0, 3)

    if (minor === 0) {
      discountValue = "0"
    } else if (sourceCurrency === "USD") {
      discountValue = String(minor / 10 ** getCurrencyDecimals(sourceCurrency))
    } else {
      const converted = await convertToUSD(
        minor,
        sourceCurrency,
        getCurrencyDecimals(sourceCurrency)
      )
      discountValue = converted.amount
    }
  }

  return {
    code: String(d.code),
    externalId: String(d.id),
    isActive: !ended && !soldOut,
    discountType,
    discountValue,
    currency: "USD",
  }
}

/**
 * Creates or updates the promo code row. Never touches the affiliate or the
 * commission settings the organization configured.
 */
export async function upsertPolarDiscount(orgId: string, discount: any) {
  const mapped = await mapDiscount(discount)

  if (!mapped) {
    // Code was removed from a discount we already track: deactivate it
    if (discount?.id) {
      await db
        .update(promotionCodes)
        .set({ isActive: false, updatedAt: new Date() })
        .where(
          and(
            eq(promotionCodes.externalId, String(discount.id)),
            eq(promotionCodes.organizationId, orgId)
          )
        )
    }
    return
  }

  await db
    .insert(promotionCodes)
    .values({
      ...mapped,
      provider: "polar",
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
        deletedAt: null,
        updatedAt: new Date(),
      },
    })
}

export async function softDeletePolarDiscount(
  orgId: string,
  discountId: string | undefined
) {
  if (!discountId) return
  await db
    .update(promotionCodes)
    .set({ isActive: false, deletedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(promotionCodes.externalId, discountId),
        eq(promotionCodes.organizationId, orgId)
      )
    )
}

/** Imports the discounts that already exist in Polar. Safe to run repeatedly. */
export async function syncPolarDiscounts(orgId: string, token: string) {
  for (let page = 1; page <= 20; page++) {
    const res = await polarFetch(token, `/v1/discounts/?limit=100&page=${page}`)
    if (!res.ok) {
      console.warn("Polar discount sync stopped:", res.status, res.message)
      return
    }

    for (const discount of res.data?.items ?? []) {
      await upsertPolarDiscount(orgId, discount)
    }

    const maxPage = res.data?.pagination?.max_page ?? 1
    if (page >= maxPage) return
  }
}
