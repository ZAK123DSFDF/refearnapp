import "server-only"
import { and, eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { promotionCodes } from "@/db/schema"
import { getCurrencyDecimals } from "@/util/CurrencyDecimal"
import { convertToUSD } from "@/util/CurrencyConvert"
import { paddleFetch } from "@/lib/server/paddle/paddleApi"

// Maps a Paddle discount payload to our promotionCodes columns.
async function mapDiscount(d: any) {
  if (!d?.id) return null

  const isPercent = d.type === "percentage"
  // percentage: "10" means 10%. flat / flat_per_seat: minor units ("500" = $5.00)
  const sourceCurrency = isPercent
    ? "USD"
    : String(d.currency_code ?? "USD")
        .toUpperCase()
        .slice(0, 3)
  const amount = Number(d.amount) || 0
  let discountValue: string

  if (isPercent) {
    discountValue = String(amount)
  } else if (amount === 0) {
    discountValue = "0"
  } else if (sourceCurrency === "USD") {
    discountValue = String(amount / 10 ** getCurrencyDecimals(sourceCurrency))
  } else {
    const converted = await convertToUSD(
      amount,
      sourceCurrency,
      getCurrencyDecimals(sourceCurrency)
    )
    discountValue = converted.amount
  }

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
    currency: "USD",
  }
}

/**
 * Creates or updates the promo code row. Never touches the affiliate or the
 * commission settings the organization configured. Safe to redeliver.
 */
export async function upsertPaddleDiscount(orgId: string, discount: any) {
  // Checkout-recovery / API-only discounts are not catalog promo codes
  if (discount?.mode === "custom") return

  const mapped = await mapDiscount(discount)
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

type PaddleDiscountsPage = {
  data?: any[]
  meta?: {
    pagination?: {
      has_more?: boolean
      next?: string | null
    }
  }
}

/** Imports discounts that already exist in Paddle. Safe to run repeatedly. */
export async function syncPaddleDiscounts(orgId: string, apiKey: string) {
  let after: string | null = null

  for (let page = 1; page <= 20; page++) {
    const query: string = after
      ? `/discounts?per_page=100&after=${encodeURIComponent(after)}`
      : `/discounts?per_page=100`

    const res = await paddleFetch<PaddleDiscountsPage>(apiKey, query)
    if (!res.ok) {
      console.warn("Paddle discount sync stopped:", res.status, res.message)
      return
    }

    const items = res.data?.data ?? []
    for (const discount of items) {
      await upsertPaddleDiscount(orgId, discount)
    }

    const pagination = res.data?.meta?.pagination
    if (!pagination?.has_more || !pagination.next) return

    let nextAfter: string | null = null
    try {
      nextAfter = new URL(pagination.next).searchParams.get("after")
    } catch {
      const lastId = items.at(-1)?.id
      nextAfter = typeof lastId === "string" ? lastId : null
    }

    if (!nextAfter) return
    after = nextAfter
  }
}
