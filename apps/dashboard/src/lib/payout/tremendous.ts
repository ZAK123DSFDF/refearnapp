import type { Currency, TremendousFeeMode } from "@/db/schema"

export const TREMENDOUS_CSV_HEADER =
  "recipient_name,recipient_email (required),amount (required),currency_code"

export const TREMENDOUS_RECIPIENT_FEE_RATE = 0.06

// Official Tremendous caps when "Pass fees to recipients" is enabled
export const TREMENDOUS_RECIPIENT_FEE_CAPS: Record<Currency, number> = {
  USD: 25,
  GBP: 20,
  EUR: 20,
  CAD: 35,
  AUD: 35,
}

export function calculateTremendousExportAmount(
  commissionAmount: number,
  currency: Currency,
  feeMode: TremendousFeeMode
): number {
  const cleanAmount = Math.max(0, Number(commissionAmount) || 0)

  if (feeMode === "split_50_50") {
    const cap = TREMENDOUS_RECIPIENT_FEE_CAPS[currency] ?? 25
    const expectedFee = Math.min(cleanAmount * TREMENDOUS_RECIPIENT_FEE_RATE, cap)
    // Org grosses up half the expected cash-out fee in the CSV amount.
    // Best paired with Tremendous's "Pass fees to recipients" setting.
    return Number((cleanAmount + expectedFee / 2).toFixed(2))
  }

  // sender_pays (4%-5% billed by Tremendous on top) and
  // recipient_pays (6% capped deducted by Tremendous on cash redemption)
  // both export the exact earned amount.
  return Number(cleanAmount.toFixed(2))
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "")
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export interface TremendousCsvRow {
  recipientName?: string | null
  recipientEmail: string
  amount: number
  currency: Currency
}

export function buildTremendousCSV(rows: TremendousCsvRow[]): string {
  const body = rows.map((row) =>
    [
      escapeCsvCell(row.recipientName ?? ""),
      escapeCsvCell(row.recipientEmail.trim()),
      escapeCsvCell(row.amount.toFixed(2)),
      escapeCsvCell(row.currency),
    ].join(",")
  )
  return [TREMENDOUS_CSV_HEADER, ...body].join("\n")
}
