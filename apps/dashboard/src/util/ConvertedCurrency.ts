import { ExchangeRate } from "@/util/ExchangeRate"

export const convertedCurrency = async <
  T extends {
    commission?: number
    paid?: number
    unpaid?: number
    eligibleUnpaid?: number
    heldUnpaid?: number
    flaggedUnpaid?: number
  },
>(
  currency: string,
  rows: T[]
): Promise<
  (T & {
    currency: string
    commission: number
    paid: number
    unpaid: number
    eligibleUnpaid?: number
    heldUnpaid?: number
    flaggedUnpaid?: number
  })[]
> => {
  const rate = await ExchangeRate(currency)

  return rows.map((row) => ({
    ...row,
    commission: (row.commission ?? 0) * rate,
    paid: (row.paid ?? 0) * rate,
    unpaid: (row.unpaid ?? 0) * rate,
    ...(row.eligibleUnpaid !== undefined
      ? { eligibleUnpaid: row.eligibleUnpaid * rate }
      : {}),
    ...(row.heldUnpaid !== undefined
      ? { heldUnpaid: row.heldUnpaid * rate }
      : {}),
    ...(row.flaggedUnpaid !== undefined
      ? { flaggedUnpaid: row.flaggedUnpaid * rate }
      : {}),
    currency,
  }))
}
