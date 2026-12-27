import { describe, it, expect } from "vitest"
import {
  TREMENDOUS_CSV_HEADER,
  TREMENDOUS_RECIPIENT_FEE_CAPS,
  calculateTremendousExportAmount,
  buildTremendousCSV,
} from "@/lib/payout/tremendous"
import {
  isTremendousReportCSV,
  parseTremendousCSV,
} from "@/lib/server/internal/parseTremendousCSV"

describe("calculateTremendousExportAmount", () => {
  it("exports exact amount under sender_pays and recipient_pays", () => {
    expect(calculateTremendousExportAmount(100, "USD", "sender_pays")).toBe(100)
    expect(calculateTremendousExportAmount(100, "USD", "recipient_pays")).toBe(
      100
    )
    expect(calculateTremendousExportAmount(75.556, "EUR", "sender_pays")).toBe(
      75.56
    )
  })

  it("adds half of the 6% fee under split_50_50 when below the currency cap", () => {
    // $75 USD → fee = $4.50 → half = $2.25 → $77.25
    expect(calculateTremendousExportAmount(75, "USD", "split_50_50")).toBe(
      77.25
    )
    // $100 USD → fee = $6.00 → half = $3.00 → $103.00
    expect(calculateTremendousExportAmount(100, "USD", "split_50_50")).toBe(103)
  })

  it("caps split_50_50 fee addition at official Tremendous currency caps", () => {
    const cases: Array<["USD" | "GBP" | "EUR" | "CAD" | "AUD", number]> = [
      ["USD", TREMENDOUS_RECIPIENT_FEE_CAPS.USD], // 25 → +12.50
      ["GBP", TREMENDOUS_RECIPIENT_FEE_CAPS.GBP], // 20 → +10.00
      ["EUR", TREMENDOUS_RECIPIENT_FEE_CAPS.EUR], // 20 → +10.00
      ["CAD", TREMENDOUS_RECIPIENT_FEE_CAPS.CAD], // 35 → +17.50
      ["AUD", TREMENDOUS_RECIPIENT_FEE_CAPS.AUD], // 35 → +17.50
    ]

    for (const [currency, cap] of cases) {
      // $1,000 * 6% = $60, always above every cap
      expect(
        calculateTremendousExportAmount(1000, currency, "split_50_50")
      ).toBe(Number((1000 + cap / 2).toFixed(2)))
    }
  })

  it("clamps negative or NaN amounts to 0", () => {
    expect(calculateTremendousExportAmount(-50, "USD", "split_50_50")).toBe(0)
    expect(
      calculateTremendousExportAmount(Number.NaN, "USD", "sender_pays")
    ).toBe(0)
  })
})

describe("buildTremendousCSV", () => {
  it("uses the exact Tremendous Testflight header and formats rows to 2 decimals", () => {
    const csv = buildTremendousCSV([
      {
        recipientName: "Jane Doe",
        recipientEmail: "  jane@example.com  ",
        amount: 50,
        currency: "USD",
      },
      {
        recipientName: null,
        recipientEmail: "bob@example.com",
        amount: 77.25,
        currency: "EUR",
      },
    ])

    expect(csv).toBe(
      [
        TREMENDOUS_CSV_HEADER,
        "Jane Doe,jane@example.com,50.00,USD",
        ",bob@example.com,77.25,EUR",
      ].join("\n")
    )
  })

  it("RFC-4180 quotes values containing commas, quotes, or newlines", () => {
    const csv = buildTremendousCSV([
      {
        recipientName: 'Doe, "Jane"',
        recipientEmail: "jane@example.com",
        amount: 25.5,
        currency: "GBP",
      },
    ])

    expect(csv.split("\n")[1]).toBe(
      '"Doe, ""Jane""",jane@example.com,25.50,GBP'
    )
  })
})

describe("isTremendousReportCSV / parseTremendousCSV", () => {
  const REAL_TESTFLIGHT_CSV = [
    "Reward,Amount (local currency),Currency Code,Recipient Name,Recipient Email,Recipient Phone,Type,Created At,Order",
    "3YDPPN55MW6V,32.0,USD,lonnie powlowski,support+aff13@refearnapp.com,,Email,2026-12-23 23:49:03 UTC,F53RR3SDVXC3",
    "FFYPMDHZN8T5,75.0,USD,kamron mayer,Support+Aff2@RefEarnApp.com,,Email,2026-12-23 23:49:03 UTC,F53RR3SDVXC3",
  ].join("\n")

  it("detects Tremendous report CSV (including UTF-8 BOM) and rejects PayPal/unrelated CSV", () => {
    expect(isTremendousReportCSV(REAL_TESTFLIGHT_CSV)).toBe(true)
    expect(isTremendousReportCSV(`\uFEFF${REAL_TESTFLIGHT_CSV}`)).toBe(true)
    expect(
      isTremendousReportCSV(
        "Transaction ID,Recipient,Unique Identifier,Amount,Fee,Total,Status,Custom Note"
      )
    ).toBe(false)
    expect(isTremendousReportCSV("")).toBe(false)
  })

  it("parses real Testflight report rows with normalized email and currency", () => {
    const { rewards } = parseTremendousCSV(`\uFEFF${REAL_TESTFLIGHT_CSV}`)
    expect(rewards).toHaveLength(2)
    expect(rewards[0]).toEqual({
      rewardId: "3YDPPN55MW6V",
      orderId: "F53RR3SDVXC3",
      amount: 32,
      currencyCode: "USD",
      recipientName: "lonnie powlowski",
      recipientEmail: "support+aff13@refearnapp.com",
      recipientPhone: null,
      deliveryType: "Email",
      createdAtRaw: "2026-12-23 23:49:03 UTC",
    })
    expect(rewards[1].recipientEmail).toBe("support+aff2@refearnapp.com")
  })

  it("throws on empty input, missing required columns, or no valid rows", () => {
    expect(() => parseTremendousCSV("   ")).toThrow(/empty/i)
    expect(() =>
      parseTremendousCSV("Reward,Recipient Email\nABC,a@b.com")
    ).toThrow(/missing required column/i)
    expect(() =>
      parseTremendousCSV(
        [
          "Reward,Amount (local currency),Currency Code,Recipient Name,Recipient Email,Recipient Phone,Type,Created At,Order",
          "BAD1,0,USD,Test,test@example.com,,Email,2026-12-23 23:49:03 UTC,ORD1",
          ",50,USD,Test,test@example.com,,Email,2026-12-23 23:49:03 UTC,ORD1",
        ].join("\n")
      )
    ).toThrow(/no valid reward rows/i)
  })
})
