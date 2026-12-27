import { describe, it, expect, vi, afterEach } from "vitest"
import { fetchRewardfulData } from "@/lib/server/migration/rewardful"

afterEach(() => {
  vi.unstubAllGlobals()
})

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

describe("fetchRewardfulData", () => {
  it("throws 400 when API secret is blank", async () => {
    await expect(fetchRewardfulData("   ")).rejects.toMatchObject({
      status: 400,
    })
  })

  it("throws 401 on invalid API secret", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonRes({ error: "Invalid API Secret." }, 401))
    )

    await expect(fetchRewardfulData("bad_key")).rejects.toMatchObject({
      status: 401,
    })
  })

  it("throws 429 on rate limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonRes({ error: "Rate limited" }, 429))
    )

    await expect(fetchRewardfulData("rf_key")).rejects.toMatchObject({
      status: 429,
    })
  })

  it("sends Basic Auth, paginates responses, and normalizes all Rewardful objects", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = new URL(String(input))
        const page = Number(url.searchParams.get("page") || "1")

        expect(url.origin).toBe("https://api.getrewardful.com")

        switch (url.pathname) {
          case "/v1/campaigns":
            return jsonRes([
              {
                id: "camp_1",
                name: "Default Program",
                url: "https://acme.test",
                private: false,
                default: true,
                reward_type: "percent",
                commission_percent: 25,
                minimum_payout_cents: 5000,
                minimum_payout_currency: "USD",
                max_commission_period_months: 12,
                days_before_referrals_expire: 60,
                days_until_commissions_are_due: 30,
                stripe_coupon_id: "coupon_25",
                visitors: 100,
                leads: 20,
                conversions: 5,
                affiliates: 2,
              },
              {
                id: "camp_flat",
                name: "Flat Bounty",
                url: "https://acme.test",
                private: true,
                default: false,
                reward_type: "amount",
                commission_amount_cents: 4500,
                commission_amount_currency: "EUR",
                minimum_payout_cents: 10000,
                minimum_payout_currency: "EUR",
                max_commission_period_months: null,
                days_before_referrals_expire: 30,
                days_until_commissions_are_due: 45,
              },
            ])

          case "/v1/affiliates":
            if (page === 1) {
              return jsonRes({
                pagination: { current_page: 1, total_pages: 2, next_page: 2 },
                data: [
                  {
                    id: "aff_1",
                    created_at: "2026-01-01T00:00:00.000Z",
                    first_name: "Alice",
                    last_name: "Smith",
                    email: "Alice@Example.com",
                    paypal_email: "PayPal@Example.com",
                    wise_email: "wise@example.com",
                    state: "active",
                    campaign: { id: "camp_1" },
                    links: [
                      {
                        id: "link_1",
                        url: "https://acme.test/?via=alice",
                        token: "alice",
                        visitors: 42,
                        leads: 5,
                        conversions: 2,
                      },
                    ],
                  },
                ],
              })
            }
            return jsonRes({
              pagination: { current_page: 2, total_pages: 2, next_page: null },
              data: [
                {
                  id: "aff_2",
                  created_at: "2026-01-02T00:00:00.000Z",
                  first_name: "Bob",
                  last_name: "",
                  email: "bob@example.com",
                  paypal_email: null,
                  wise_email: null,
                  state: "suspicious",
                  campaign: { id: "camp_1" },
                  links: [],
                },
              ],
            })

          case "/v1/affiliate_links":
            return jsonRes([])

          case "/v1/affiliate_coupons":
            return jsonRes([
              {
                id: "ac_1",
                external_id: "promo_123",
                token: "ALICE25",
                archived: false,
                affiliate_id: "aff_1",
              },
            ])

          case "/v1/referrals":
            return jsonRes([
              {
                id: "ref_1",
                conversion_state: "conversion",
                created_at: "2026-02-01T00:00:00.000Z",
                became_lead_at: "2026-02-01T01:00:00.000Z",
                became_conversion_at: "2026-02-02T00:00:00.000Z",
                customer: {
                  id: "cus_123",
                  email: "Buyer@Example.com",
                  platform: "stripe",
                },
                affiliate: { id: "aff_1", email: "alice@example.com" },
                link: { token: "alice" },
              },
            ])

          case "/v1/commissions":
            return jsonRes([
              {
                id: "comm_1",
                amount: 2500,
                currency: "USD",
                state: "due",
                due_at: "2026-03-04T00:00:00.000Z",
                paid_at: null,
                voided_at: null,
                created_at: "2026-02-02T00:00:00.000Z",
                sale: {
                  id: "sale_1",
                  currency: "USD",
                  stripe_charge_id: "ch_123",
                  sale_amount_cents: 10000,
                  refund_amount_cents: 0,
                  charged_at: "2026-02-02T00:00:00.000Z",
                  referral: {
                    id: "ref_1",
                    customer: {
                      id: "cus_123",
                      email: "buyer@example.com",
                      platform: "stripe",
                    },
                    link: { token: "alice" },
                  },
                  affiliate: { id: "aff_1", email: "alice@example.com" },
                },
              },
              {
                id: "comm_2",
                amount: 1000,
                currency: "EUR",
                state: "voided",
                created_at: "2026-02-05T00:00:00.000Z",
                voided_at: "2026-02-06T00:00:00.000Z",
                sale: {
                  id: "sale_2",
                  currency: "JPY", // unsupported -> falls back to USD, keeps rawCurrency
                  sale_amount_cents: 5000,
                  refund_amount_cents: 5000,
                  charged_at: "2026-02-05T00:00:00.000Z",
                },
              },
            ])

          case "/v1/payouts":
            return jsonRes([
              {
                id: "pay_1",
                currency: "USD",
                state: "paid",
                amount: 2500,
                paid_at: "2026-03-05T00:00:00.000Z",
                created_at: "2026-03-04T00:00:00.000Z",
                affiliate: { id: "aff_1", email: "alice@example.com" },
              },
            ])

          default:
            return jsonRes({}, 404)
        }
      }
    )

    vi.stubGlobal("fetch", fetchMock)

    const result = await fetchRewardfulData("rf_secret_123", "USD")

    const expectedAuth = `Basic ${Buffer.from("rf_secret_123:").toString("base64")}`
    expect((fetchMock.mock.calls[0][1] as RequestInit).headers).toMatchObject({
      Authorization: expectedAuth,
    })

    expect(result.provider).toBe("rewardful")
    expect(result.campaigns[0]).toMatchObject({
      externalId: "camp_1",
      commissionType: "PERCENTAGE",
      commissionValue: "25.00",
      commissionDurationValue: 12,
      commissionDurationUnit: "month",
      cookieLifetimeValue: 60,
      cookieLifetimeUnit: "day",
      minimumPayoutThreshold: "50.00",
      holdPeriodDays: 30,
      programType: "open",
    })
    expect(result.campaigns[1]).toMatchObject({
      externalId: "camp_flat",
      commissionType: "FLAT_FEE",
      commissionValue: "45.00",
      currency: "EUR",
      programType: "invite_only",
      minimumPayoutThreshold: "100.00",
      holdPeriodDays: 45,
    })

    expect(result.affiliates).toHaveLength(2)
    expect(result.affiliates[0]).toMatchObject({
      name: "Alice Smith",
      email: "alice@example.com",
      paypalEmail: "paypal@example.com",
      wiseEmail: "wise@example.com",
      status: "active",
    })
    expect(result.affiliates[1]).toMatchObject({
      email: "bob@example.com",
      status: "suspended",
    })

    expect(result.links).toHaveLength(1)
    expect(result.links[0]).toMatchObject({ token: "alice", visitors: 42 })

    expect(result.coupons[0]).toMatchObject({
      externalId: "promo_123",
      stripeCouponId: "coupon_25",
      code: "ALICE25",
      isActive: true,
    })

    expect(result.referrals[0]).toMatchObject({
      signupEmail: "buyer@example.com",
      state: "conversion",
      linkToken: "alice",
    })

    expect(result.commissions[0]).toMatchObject({
      transactionId: "ch_123",
      amount: "100.00",
      commission: "25.00",
      status: "approved",
      reason: "one_time",
    })
    expect(result.commissions[1]).toMatchObject({
      transactionId: "rf_comm_comm_2",
      customerId: "rf_cus_comm_2",
      currency: "USD",
      rawCurrency: "JPY",
      status: "rejected",
      reason: "refund",
    })

    expect(result.payouts[0]).toMatchObject({
      externalId: "pay_1",
      amount: "25.00",
      state: "paid",
    })

    expect(
      result.warnings.some(
        (w) => w.scope === "coupon" && w.message.includes("0%")
      )
    ).toBe(true)
  })

  it("skips optional endpoints gracefully when Rewardful returns 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input))
        if (url.pathname === "/v1/campaigns") return jsonRes([])
        if (url.pathname === "/v1/affiliates") return jsonRes([])
        return jsonRes({ error: "Forbidden" }, 403)
      })
    )

    const result = await fetchRewardfulData("rf_limited_key")
    expect(result.coupons).toEqual([])
    expect(result.referrals).toEqual([])
    expect(result.commissions).toEqual([])
    expect(result.payouts).toEqual([])
    expect(result.warnings.length).toBeGreaterThanOrEqual(4)
  })
})
