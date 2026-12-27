import { describe, it, expect, vi, afterEach } from "vitest"
import { fetchToltData } from "@/lib/server/migration/tolt"

afterEach(() => {
  vi.unstubAllGlobals()
})

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const page = (
  data: unknown[],
  extra: { has_more?: boolean; next_cursor?: string | null } = {}
) => ({
  success: true,
  message: "OK",
  data,
  has_more: extra.has_more ?? false,
  next_cursor: extra.next_cursor ?? null,
  prev_cursor: null,
})

describe("fetchToltData", () => {
  it("throws 400 when API key is blank", async () => {
    await expect(fetchToltData("   ")).rejects.toMatchObject({ status: 400 })
  })

  it("throws 401 on invalid API key and 429 on rate limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          jsonRes({ success: false, message: "Unauthorized" }, 401)
        )
        .mockResolvedValueOnce(
          jsonRes({ success: false, message: "Too many requests" }, 429)
        )
    )

    await expect(fetchToltData("bad_key")).rejects.toMatchObject({ status: 401 })
    await expect(fetchToltData("tolt_key")).rejects.toMatchObject({
      status: 429,
    })
  })

  it("sends Bearer auth, paginates with cursors, and normalizes all Tolt v2 objects", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = new URL(String(input))
        const after = url.searchParams.get("starting_after")

        expect(url.origin).toBe("https://platform.tolt.com")

        switch (url.pathname) {
          case "/v2/partners":
            if (!after) {
              return jsonRes(
                page(
                  [
                    {
                      id: "part_1",
                      email: "Jordan@Example.com",
                      first_name: "Jordan",
                      last_name: "Lee",
                      display_name: "Jordan Lee",
                      company_name: "Jordan Studio",
                      status: "active",
                      program_id: "prg_1",
                      website_url: "https://jordan.example.com",
                      completed_onboarding: true,
                      created_at: "2026-01-01T00:00:00.000Z",
                    },
                  ],
                  { has_more: true, next_cursor: "cur_page2" }
                )
              )
            }
            return jsonRes(
              page([
                {
                  id: "part_2",
                  email: "pending@example.com",
                  first_name: null,
                  last_name: null,
                  display_name: null,
                  company_name: "Pending Co",
                  status: "pending",
                  program_id: "prg_1",
                  website_url: null,
                  completed_onboarding: false,
                  created_at: "2026-01-02T00:00:00.000Z",
                },
              ])
            )

          case "/v2/links":
            return jsonRes(
              page([
                {
                  id: "lnk_1",
                  value: "jordan",
                  param: "ref",
                  status: "active",
                  partner_id: "part_1",
                  program_id: "prg_1",
                  campaign_id: null,
                  created_at: "2026-01-01T00:00:00.000Z",
                },
              ])
            )

          case "/v2/clicks":
            return jsonRes(
              page([
                {
                  id: "clk_1",
                  link_id: "lnk_1",
                  partner_id: "part_1",
                  created_at: "2026-01-10T00:00:00.000Z",
                },
                {
                  id: "clk_2",
                  link_id: "lnk_1",
                  partner_id: "part_1",
                  created_at: "2026-01-11T00:00:00.000Z",
                },
              ])
            )

          case "/v2/promotion-codes":
            return jsonRes(
              page([
                {
                  id: "promo_1",
                  code: "JORDAN20",
                  type: "percentage",
                  value: "20",
                  duration: "repeating",
                  duration_in_months: "3",
                  active: true,
                  external_id: "stripe_promo_1",
                  partner_id: "part_1",
                },
                {
                  id: "promo_2",
                  code: "FLAT15",
                  type: "fixed",
                  value: "15",
                  duration: "one-time",
                  duration_in_months: null,
                  active: false,
                  external_id: null,
                  partner_id: "part_1",
                },
              ])
            )

          case "/v2/customers":
            return jsonRes(
              page([
                {
                  id: "cus_tolt_1",
                  customer_id: "cus_stripe_1",
                  identifier: "buyer@example.com",
                  email: "Buyer@Example.com",
                  status: "active",
                  subscription_id: "sub_stripe_1",
                  partner_id: "part_1",
                  link_id: "lnk_1",
                  click_id: "clk_1",
                  lead_at: "2026-02-01T00:00:00.000Z",
                  active_at: "2026-02-02T00:00:00.000Z",
                  created_at: "2026-02-01T00:00:00.000Z",
                },
              ])
            )

          case "/v2/transactions":
            return jsonRes(
              page([
                {
                  id: "txn_1",
                  amount: "5000",
                  amount_excluding_tax: "5000",
                  currency: "usd",
                  status: "paid",
                  source: "stripe",
                  billing_type: "subscription",
                  partner_id: "part_1",
                  customer_id: "cus_tolt_1",
                  charge_id: "ch_shared",
                  click_id: "clk_1",
                  metadata: {
                    subscription_id: "sub_stripe_1",
                    billing_reason: "subscription_create",
                  },
                  created_at: "2026-02-02T00:00:00.000Z",
                },
                {
                  id: "txn_2",
                  amount: "5000",
                  amount_excluding_tax: "5000",
                  currency: "usd",
                  status: "paid",
                  source: "paddle",
                  billing_type: "one_time",
                  partner_id: "part_1",
                  customer_id: "cus_tolt_1",
                  charge_id: "ch_unique",
                  click_id: null,
                  metadata: null,
                  created_at: "2026-02-05T00:00:00.000Z",
                },
              ])
            )

          case "/v2/commissions":
            return jsonRes(
              page([
                // Two commissions share charge_id "ch_shared" -> must fall back to tolt_comm_<id>
                {
                  id: "comm_1",
                  amount: "1000",
                  currency: "usd",
                  revenue: "5000",
                  status: "approved",
                  source: "stripe",
                  partner_id: "part_1",
                  customer_id: "cus_tolt_1",
                  transaction_id: "txn_1",
                  charge_id: "ch_shared",
                  charge_status: "paid",
                  is_self_referral: false,
                  scheduled_approval_date: "2026-03-04T00:00:00.000Z",
                  created_at: "2026-02-02T00:00:00.000Z",
                },
                {
                  id: "comm_reversal",
                  amount: "-1000",
                  currency: "usd",
                  revenue: "5000",
                  status: "pending",
                  source: "stripe",
                  partner_id: "part_1",
                  customer_id: "cus_tolt_1",
                  transaction_id: "txn_1",
                  charge_id: "ch_shared",
                  charge_status: "refunded",
                  is_self_referral: false,
                  scheduled_approval_date: null,
                  created_at: "2026-02-03T00:00:00.000Z",
                },
                // Unique charge_id preserved + self-referral flagged
                {
                  id: "comm_unique",
                  amount: "1500",
                  currency: "jpy", // unsupported -> falls back to USD, keeps rawCurrency
                  revenue: "5000",
                  status: "pending",
                  source: "paddle",
                  partner_id: "part_1",
                  customer_id: "cus_tolt_1",
                  transaction_id: "txn_2",
                  charge_id: "ch_unique",
                  charge_status: "paid",
                  is_self_referral: true,
                  scheduled_approval_date: null,
                  created_at: "2026-02-05T00:00:00.000Z",
                },
              ])
            )

          case "/v2/payouts":
            return jsonRes(
              page([
                {
                  id: "pout_paid",
                  partner_id: "part_1",
                  status: "paid",
                  amount: "12500",
                  currency: "usd",
                  paid_at: null, // dashboard-marked paid payout
                  created_at: "2026-03-01T00:00:00.000Z",
                },
                {
                  id: "pout_pending",
                  partner_id: "part_1",
                  status: "pending",
                  amount: "5000",
                  currency: "usd",
                  paid_at: null,
                  created_at: "2026-03-02T00:00:00.000Z",
                },
              ])
            )

          default:
            return jsonRes({}, 404)
        }
      }
    )

    vi.stubGlobal("fetch", fetchMock)

    const result = await fetchToltData("tolt_secret_123", "USD")

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Bearer tolt_secret_123",
    })

    expect(result.provider).toBe("tolt")
    expect(result.campaigns).toEqual([])

    // Cursor pagination fetched both partner pages
    expect(result.affiliates).toHaveLength(2)
    expect(result.affiliates[0]).toMatchObject({
      name: "Jordan Lee",
      email: "jordan@example.com",
      status: "active",
      websiteUrl: "https://jordan.example.com",
      onboardingCompleted: true,
    })
    expect(result.affiliates[1]).toMatchObject({
      name: "Pending Co",
      email: "pending@example.com",
      status: "pending",
      onboardingCompleted: false,
    })

    // Clicks aggregated onto link
    expect(result.links).toHaveLength(1)
    expect(result.links[0]).toMatchObject({
      token: "jordan",
      visitors: 2,
      leads: 1,
      conversions: 1,
    })

    // Real promo code discounts + durations preserved
    expect(result.coupons[0]).toMatchObject({
      externalId: "stripe_promo_1",
      code: "JORDAN20",
      discountType: "PERCENTAGE",
      discountValue: "20.00",
      durationValue: 3,
      durationUnit: "month",
      isActive: true,
    })
    expect(result.coupons[1]).toMatchObject({
      externalId: "promo_2",
      code: "FLAT15",
      discountType: "FLAT_FEE",
      discountValue: "15.00",
      durationValue: 1,
      durationUnit: "month",
      isActive: false,
    })

    // Referrals mapped from customers
    expect(result.referrals[0]).toMatchObject({
      signupEmail: "buyer@example.com",
      customerId: "cus_stripe_1",
      linkToken: "jordan",
      state: "conversion",
    })

    // Duplicate charge_id protected; unique charge_id preserved; refund & self-referral mapped
    expect(result.commissions[0]).toMatchObject({
      transactionId: "tolt_comm_comm_1",
      subscriptionId: "sub_stripe_1",
      amount: "50.00",
      commission: "10.00",
      status: "approved",
      reason: "subscription_create",
      paymentProvider: "stripe",
    })
    expect(result.commissions[1]).toMatchObject({
      transactionId: "tolt_comm_comm_reversal",
      commission: "-10.00",
      reason: "refund",
    })
    expect(result.commissions[2]).toMatchObject({
      transactionId: "ch_unique",
      currency: "USD",
      rawCurrency: "JPY",
      status: "flagged",
      paymentProvider: "paddle",
    })

    expect(result.payouts).toHaveLength(2)
    expect(result.payouts[0]).toMatchObject({
      externalId: "pout_paid",
      amount: "125.00",
      state: "paid",
      paidAt: null,
    })
    expect(result.payouts[1]).toMatchObject({
      externalId: "pout_pending",
      state: "pending",
    })

    // Warnings for missing payout emails + program settings
    expect(
      result.warnings.some((w) => w.message.includes("payout emails"))
    ).toBe(true)
    expect(
      result.warnings.some((w) => w.message.includes("program commission rules"))
    ).toBe(true)
  })

  it("skips optional endpoints gracefully when Tolt returns 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input))
        if (url.pathname === "/v2/partners") return jsonRes(page([]))
        return jsonRes({ success: false, message: "Forbidden" }, 403)
      })
    )

    const result = await fetchToltData("tolt_limited_key")
    expect(result.links).toEqual([])
    expect(result.coupons).toEqual([])
    expect(result.referrals).toEqual([])
    expect(result.commissions).toEqual([])
    expect(result.payouts).toEqual([])
  })
})
