import { describe, it, expect } from "vitest"
import {
  calcCommission,
  normalizeCommissionType,
} from "@/lib/server/polar/resolvePolarAttribution"
import { verifyPolarWebhook } from "@/lib/server/polar/verifyPolarWebhook"
import { calculateExpirationDate } from "@/util/CalculateExpiration"
import { getCurrencyDecimals } from "@/util/CurrencyDecimal"
import { safeFormatAmount } from "@/util/SafeParse"
import {
  newLegacySecret,
  newStandardSecret,
  signPolar,
} from "../helpers/polar/sign"

describe("calcCommission", () => {
  it.each([
    [100, "PERCENTAGE", "50", 50],
    [100, "PERCENTAGE", "12.5", 12.5],
    [80, "PERCENTAGE", "25", 20],
    [100, "FLAT_FEE", "7.5", 7.5],
    [0, "PERCENTAGE", "50", 0],
    [0, "FLAT_FEE", "10", 0], // flat fee on a free order pays nothing
    [-20, "PERCENTAGE", "50", 0], // negatives are handled by the credit path, not here
    [100, "PERCENTAGE", "abc", 0], // garbage value → 0, never NaN
    [100, "FLAT_FEE", "", 0],
  ] as const)(
    "calcCommission(%s, %s, %j) = %s",
    (amount, type, value, expected) => {
      expect(calcCommission(amount, type, value)).toBe(expected)
    }
  )
})

describe("normalizeCommissionType", () => {
  it.each([
    ["percentage", "PERCENTAGE"],
    ["PERCENTAGE", "PERCENTAGE"],
    ["Percent", "PERCENTAGE"],
    ["fixed", "FLAT_FEE"],
    ["FLAT_FEE", "FLAT_FEE"],
    ["flat", "FLAT_FEE"],
    [undefined, "FLAT_FEE"],
    [null, "FLAT_FEE"],
  ])("%j → %s", (input, expected) => {
    expect(normalizeCommissionType(input)).toBe(expected)
  })
})

describe("calculateExpirationDate", () => {
  const base = new Date("2026-01-31T00:00:00.000Z")
  it("adds days", () =>
    expect(calculateExpirationDate(base, 30, "day").toISOString()).toBe(
      "2026-03-02T00:00:00.000Z"
    ))
  it("adds weeks", () =>
    expect(calculateExpirationDate(base, 2, "week").toISOString()).toBe(
      "2026-02-14T00:00:00.000Z"
    ))
  it("adds months (month-end clamps)", () =>
    expect(calculateExpirationDate(base, 1, "month").toISOString()).toBe(
      "2026-02-28T00:00:00.000Z"
    ))
  it("adds years", () =>
    expect(calculateExpirationDate(base, 1, "year").toISOString()).toBe(
      "2027-01-31T00:00:00.000Z"
    ))
  it("null duration → no extension, null unit → days", () =>
    expect(calculateExpirationDate(base, null, null).getTime()).toBe(
      base.getTime()
    ))
  it("unknown unit → 7 days", () =>
    expect(calculateExpirationDate(base, 5, "fortnight").toISOString()).toBe(
      "2026-02-07T00:00:00.000Z"
    ))
})

describe("currency helpers", () => {
  it.each([
    ["usd", 2],
    ["EUR", 2],
    ["jpy", 0],
    ["KRW", 0],
    ["kwd", 3],
    ["BHD", 3],
    ["unknown", 2],
  ])("getCurrencyDecimals(%s) = %s", (c, d) => {
    expect(getCurrencyDecimals(c)).toBe(d)
  })
  it.each([
    [10000, "10000.00"],
    ["2500", "2500.00"],
    [undefined, "0.00"],
    [null, "0.00"],
    ["", "0.00"],
  ])("safeFormatAmount(%j) = %s", (i, o) => {
    expect(safeFormatAmount(i)).toBe(o)
  })
})

describe("verifyPolarWebhook", () => {
  const body = JSON.stringify({ type: "order.paid", data: { id: "ord_1" } })
  const check = (headers: Record<string, string>, secret: string, b = body) =>
    verifyPolarWebhook(b, new Headers(headers), secret)

  it("accepts a standard-webhooks secret", () => {
    const secret = newStandardSecret()
    expect(check(signPolar(body, secret), secret)).toBe(true)
  })
  it("accepts a legacy secret", () => {
    const secret = newLegacySecret()
    expect(check(signPolar(body, secret), secret)).toBe(true)
  })
  it("rejects a wrong secret", () =>
    expect(
      check(signPolar(body, newStandardSecret()), newStandardSecret())
    ).toBe(false))
  it("rejects a changed body", () => {
    const secret = newStandardSecret()
    expect(check(signPolar(body, secret), secret, body + " ")).toBe(false)
  })
  it("rejects a 10-minute-old timestamp", () => {
    const secret = newStandardSecret()
    expect(
      check(
        signPolar(body, secret, { timestamp: new Date(Date.now() - 600_000) }),
        secret
      )
    ).toBe(false)
  })
  it("rejects missing headers", () =>
    expect(check({}, newStandardSecret())).toBe(false))
})
