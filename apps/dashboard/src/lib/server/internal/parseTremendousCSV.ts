import Papa from "papaparse"

export interface TremendousReportRow {
  rewardId: string
  orderId: string | null
  amount: number
  currencyCode: string
  recipientName: string | null
  recipientEmail: string
  recipientPhone: string | null
  deliveryType: string | null
  createdAtRaw: string | null
}

const REQUIRED_HEADERS = [
  "Reward",
  "Amount (local currency)",
  "Currency Code",
  "Recipient Email",
  "Order",
]

function stripBom(text: string): string {
  return text.replace(/^\uFEFF/, "")
}

export function isTremendousReportCSV(csvText: string): boolean {
  const firstLine = stripBom(csvText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)

  if (!firstLine) return false

  return (
    firstLine.includes("Amount (local currency)") &&
    firstLine.includes("Recipient Email") &&
    firstLine.includes("Reward")
  )
}

export function parseTremendousCSV(csvText: string): {
  rewards: TremendousReportRow[]
} {
  const cleaned = stripBom(csvText).trim()
  if (!cleaned) {
    throw new Error("Tremendous CSV is empty.")
  }

  const parsed = Papa.parse<Record<string, string>>(cleaned, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  })

  const headers = parsed.meta.fields?.map((h) => h.trim()) ?? []
  const missing = REQUIRED_HEADERS.filter((h) => !headers.includes(h))
  if (missing.length > 0) {
    throw new Error(
      `Invalid Tremendous CSV: missing required column(s): ${missing.join(", ")}`
    )
  }

  const rewards: TremendousReportRow[] = []

  for (const row of parsed.data) {
    const rewardId = (row["Reward"] ?? "").trim()
    const recipientEmail = (row["Recipient Email"] ?? "").trim().toLowerCase()
    const currencyCode = (row["Currency Code"] ?? "").trim().toUpperCase()
    const rawAmount = (row["Amount (local currency)"] ?? "")
      .replace(/,/g, "")
      .trim()
    const amount = Number.parseFloat(rawAmount)

    if (
      !rewardId ||
      !recipientEmail ||
      !currencyCode ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      continue
    }

    rewards.push({
      rewardId,
      orderId: (row["Order"] ?? "").trim() || null,
      amount,
      currencyCode,
      recipientName: (row["Recipient Name"] ?? "").trim() || null,
      recipientEmail,
      recipientPhone: (row["Recipient Phone"] ?? "").trim() || null,
      deliveryType: (row["Type"] ?? "").trim() || null,
      createdAtRaw: (row["Created At"] ?? "").trim() || null,
    })
  }

  if (rewards.length === 0) {
    throw new Error("Invalid Tremendous CSV: no valid reward rows found.")
  }

  return { rewards }
}
