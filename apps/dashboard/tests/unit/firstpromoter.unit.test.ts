import { describe, it, expect, vi, afterEach } from "vitest"
import { fetchFirstPromoterData } from "@/lib/server/migration/firstpromoter"

afterEach(() => {
  vi.unstubAllGlobals()
})

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

describe("fetchFirstPromoterData", () => {
  it("throws 400 when API key or Account ID is missing", async () => {
    await expect(fetchFirstPromoterData("  ", "acc_1")).rejects.toMatchObject({
      status: 400,
    })
    await expect(
      fetchFirstPromoterData("fp_key", "  ")
    ).rejects.toMatchObject({ status: 400 })
  })

  it("throws 401 on invalid key, 403 on forbidden, and 429 on rate limit", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(jsonRes({}, 401))
        .mockResolvedValueOnce(jsonRes({ message: "Forbidden" }, 403))
        .mockResolvedValueOnce(jsonRes({ message: "Rate limited" }, 429))
    )

    await expect(
      fetchFirstPromoterData("bad_key", "acc_1")
    ).rejects.toMatchObject({ status: 401 })
    await expect(
      fetchFirstPromoterData("fp_key", "bad_acc")
    ).rejects.toMatchObject({ status: 403 })
    await expect(
      fetchFirstPromoterData("fp_key", "acc_1")
    ).rejects.toMatchObject({ status: 429 })
  })

  it("sends Bearer + Account-ID headers and normalizes all FirstPromoter v2 objects", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = new URL(String(input))
        expect(url.origin).toBe("https://api.firstpromoter.com")
        expect(url.pathname.startsWith("/api/v2/company/")).toBe(true)

        switch (url.pathname) {
          case "/api/v2/company/promoters":
            return jsonRes({
              data: [
                {
                  id: 101,
                  email: "Jane@Example.com",
                  name: "Jane Doe",
                  is_confirmed: true,
                  joined_at: "2026-01-01T00:00:00.000Z",
                  archived_at: null,
                  profile: {
                    first_name: "Jane",
                    last_name: "Doe",
                    website: "https://jane.example.com",
                  },
                  stats: {
                    clicks_count: 55,
                    referrals_count: 3,
                    customers_count: 1,
                  },
                  promoter_campaigns: [
                    {
                      id: 501,
                      campaign_id: 10,
                      state: "accepted",
                      ref_token: "jane",
                      ref_link: "https://acme.test/?fpr=jane",
                      coupon: "JANE10",
                    },
                  ],
                },
                {
                  id: 102,
                  email: "archived@example.com",
                  name: "",
                  is_confirmed: false,
                  joined_at: "2026-01-02T00:00:00.000Z",
                  archived_at: "2026-02-01T00:00:00.000Z",
                  profile: { first_name: "Arch", last_name: "Promoter" },
                  stats: { clicks_count: 0 },
                  promoter_campaigns: [
                    {
                      id: 502,
                      campaign_id: 10,
                      state: "accepted",
                      ref_token: "arch",
                    },
                  ],
                },
              ],
              meta: { pending_count: 0 },
            })

          case "/api/v2/company/promoter_campaigns":
            return jsonRes([
              {
                id: 501,
                campaign_id: 10,
                promoter_id: 101,
                ref_token: "jane",
                ref_link: "https://acme.test/?fpr=jane",
                stats: { clicks_count: 55, referrals_count: 3, customers_count: 1 },
              },
            ])

          case "/api/v2/company/promo_codes":
            return jsonRes([
              {
                id: 901,
                code: "JANE10",
                ext_id: "promo_stripe_901",
                promoter_campaign_id: 501,
                archived_at: null,
              },
            ])

          case "/api/v2/company/referrals":
            return jsonRes([
              {
                id: 701,
                email: "Buyer@Example.com",
                uid: "user_701",
                state: "active",
                created_at: "2026-02-01T00:00:00.000Z",
                customer_since: "2026-02-02T00:00:00.000Z",
                promoter_campaign: {
                  id: 501,
                  promoter_id: 101,
                  promoter: { id: 101, email: "jane@example.com" },
                },
              },
            ])

          case "/api/v2/company/commissions":
            return jsonRes([
              // Paid commission (status=approved, is_paid=true -> "paid")
              {
                id: 801,
                status: "approved",
                is_paid: true,
                is_self_referral: false,
                fraud_check: "no_suspicion",
                sale_amount: 10000,
                original_sale_currency: "USD",
                event_id: "evt_unique",
                amount: 2000,
                unit: "cash",
                created_at: "2026-02-02T00:00:00.000Z",
                status_updated_at: "2026-03-01T00:00:00.000Z",
                promoter_campaign: { id: 501, promoter_id: 101 },
                referral: { id: 701, email: "buyer@example.com", uid: "user_701" },
              },
              // Duplicate event_id pair (split/refund) -> falls back to fp_comm_<id>
              {
                id: 802,
                status: "pending",
                is_paid: false,
                is_self_referral: false,
                fraud_check: "same_ip_suspicion",
                sale_amount: 5000,
                original_sale_currency: "JPY", // unsupported -> USD fallback
                event_id: "evt_shared",
                amount: 1000,
                unit: "cash",
                created_at: "2026-02-05T00:00:00.000Z",
                promoter_campaign: { id: 501, promoter_id: 101 },
                referral: { id: 701, email: "buyer@example.com" },
              },
              {
                id: 803,
                status: "approved",
                is_paid: false,
                is_self_referral: false,
                fraud_check: "no_suspicion",
                sale_amount: -5000,
                original_sale_currency: "USD",
                event_id: "evt_shared",
                amount: -1000,
                unit: "cash",
                created_at: "2026-02-06T00:00:00.000Z",
                promoter_campaign: { id: 501, promoter_id: 101 },
                referral: { id: 701, email: "buyer@example.com" },
              },
              // Non-cash reward -> skipped with warning
              {
                id: 804,
                status: "approved",
                is_paid: false,
                sale_amount: 5000,
                amount: 1,
                unit: "free_months",
                created_at: "2026-02-07T00:00:00.000Z",
                promoter_campaign: { id: 501, promoter_id: 101 },
              },
            ])

          case "/api/v2/company/payouts":
            return jsonRes([
              {
                id: 601,
                status: "completed",
                amount: 2000,
                unit: "cash",
                paid_at: "2026-03-05T00:00:00.000Z",
                created_at: "2026-03-04T00:00:00.000Z",
                promoter: { id: 101, email: "jane@example.com" },
              },
              {
                id: 602,
                status: "pending",
                amount: 1000,
                unit: "cash",
                created_at: "2026-03-06T00:00:00.000Z",
                promoter: { id: 101, email: "jane@example.com" },
              },
              {
                id: 603,
                status: "completed",
                amount: 50,
                unit: "credits",
                created_at: "2026-03-06T00:00:00.000Z",
                promoter: { id: 101, email: "jane@example.com" },
              },
            ])

          default:
            return jsonRes({}, 404)
        }
      }
    )

    vi.stubGlobal("fetch", fetchMock)

    const result = await fetchFirstPromoterData("fp_secret", "acc_99", "USD")

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Bearer fp_secret",
      "Account-ID": "acc_99",
    })

    expect(result.provider).toBe("firstpromoter")
    expect(result.affiliates).toHaveLength(2)
    expect(result.affiliates[0]).toMatchObject({
      name: "Jane Doe",
      email: "jane@example.com",
      status: "active",
      websiteUrl: "https://jane.example.com",
      onboardingCompleted: true,
    })
    expect(result.affiliates[1]).toMatchObject({
      name: "Arch Promoter",
      email: "archived@example.com",
      status: "suspended",
      onboardingCompleted: false,
    })

    expect(result.links[0]).toMatchObject({ token: "jane", visitors: 55 })

    // Nested coupon replaced by dedicated /promo_codes record with real ext_id
    expect(result.coupons).toHaveLength(1)
    expect(result.coupons[0]).toMatchObject({
      externalId: "promo_stripe_901",
      code: "JANE10",
      isActive: true,
    })

    expect(result.referrals[0]).toMatchObject({
      signupEmail: "buyer@example.com",
      customerId: "user_701",
      linkToken: "jane",
      state: "conversion",
    })

    // Non-cash commission skipped; cash commissions normalized accurately
    expect(result.commissions).toHaveLength(3)
    expect(result.commissions[0]).toMatchObject({
      transactionId: "evt_unique",
      status: "paid",
      amount: "100.00",
      commission: "20.00",
    })
    expect(result.commissions[1]).toMatchObject({
      transactionId: "fp_comm_802",
      status: "flagged",
      currency: "USD",
      rawCurrency: "JPY",
    })
    expect(result.commissions[2]).toMatchObject({
      transactionId: "fp_comm_803",
      commission: "-10.00",
      reason: "refund",
    })

    // Non-cash payout skipped
    expect(result.payouts).toHaveLength(2)
    expect(result.payouts[0]).toMatchObject({
      externalId: "601",
      amount: "20.00",
      state: "paid",
    })
    expect(result.payouts[1]).toMatchObject({
      externalId: "602",
      state: "pending",
    })

    expect(
      result.warnings.some((w) => w.message.includes("non-cash commission"))
    ).toBe(true)
    expect(
      result.warnings.some((w) => w.message.includes("non-cash payout"))
    ).toBe(true)
  })

  it("skips optional endpoints gracefully when FirstPromoter returns 403", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input))
        if (url.pathname === "/api/v2/company/promoters") return jsonRes({ data: [] })
        return jsonRes({ message: "Forbidden" }, 403)
      })
    )

    const result = await fetchFirstPromoterData("fp_limited", "acc_1")
    expect(result.coupons).toEqual([])
    expect(result.referrals).toEqual([])
    expect(result.commissions).toEqual([])
    expect(result.payouts).toEqual([])
  })
})
