import { describe, it, expect, vi, afterEach } from "vitest"
import {
  createPaypalBatchPayout,
  getPaypalAccessToken,
  getPaypalBaseUrl,
  PaypalApiError,
  verifyPaypalWebhookSignature,
} from "@/lib/server/paypal/client"

afterEach(() => {
  vi.unstubAllGlobals()
})

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

describe("PayPal client helpers", () => {
  it("resolves sandbox and production base URLs", () => {
    expect(getPaypalBaseUrl("sandbox")).toBe("https://api-m.sandbox.paypal.com")
    expect(getPaypalBaseUrl("production")).toBe("https://api-m.paypal.com")
  })

  it("exchanges Client ID + Secret for Bearer token using Basic auth", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonRes({ access_token: "tok_123", expires_in: 3600 }))
    vi.stubGlobal("fetch", fetchMock)

    const token = await getPaypalAccessToken("cid_1", "sec_1", "sandbox")
    expect(token).toBe("tok_123")

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api-m.sandbox.paypal.com/v1/oauth2/token")
    expect(init.headers.Authorization).toBe(
      `Basic ${Buffer.from("cid_1:sec_1").toString("base64")}`
    )
    expect(init.body).toBe("grant_type=client_credentials")
  })

  it("throws PaypalApiError on 401 OAuth failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          jsonRes(
            {
              error: "invalid_client",
              error_description: "Client Authentication failed",
            },
            401
          )
        )
    )

    await expect(
      getPaypalAccessToken("bad", "bad", "sandbox")
    ).rejects.toMatchObject({
      name: PaypalApiError.name,
      status: 401,
      message: "Client Authentication failed",
    })
  })

  it("sends PayPal-Request-Id and sender_batch_id for idempotency and surfaces 403 nicely", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonRes({}, 403))
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      createPaypalBatchPayout("tok_123", "production", {
        batchId: "batch_abc",
        items: [
          {
            recipient_type: "EMAIL",
            amount: { value: "50.00", currency: "USD" },
            receiver: "aff@example.com",
            note: "Ref: REF1",
            sender_item_id: "REF1",
          },
        ],
      })
    ).rejects.toMatchObject({
      status: 403,
      message: "PayPal Payouts API is not enabled on this business account.",
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api-m.paypal.com/v1/payments/payouts")
    expect(init.headers["PayPal-Request-Id"]).toBe("batch_abc")
    expect(JSON.parse(init.body).sender_batch_header.sender_batch_id).toBe(
      "batch_abc"
    )
  })

  it("verifies webhook signatures strictly against SUCCESS status", async () => {
    const payload = {
      authAlgo: "SHA256withRSA",
      certUrl: "https://api.sandbox.paypal.com/cert.pem",
      transmissionId: "tx-1",
      transmissionSig: "sig-1",
      transmissionTime: "2026-12-25T00:00:00Z",
      webhookId: "WH-123",
      webhookEvent: { id: "EVT-1" },
    }

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonRes({ verification_status: "SUCCESS" }))
    )
    expect(await verifyPaypalWebhookSignature("tok", "sandbox", payload)).toBe(
      true
    )

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonRes({ verification_status: "FAILURE" }))
    )
    expect(await verifyPaypalWebhookSignature("tok", "sandbox", payload)).toBe(
      false
    )

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")))
    expect(await verifyPaypalWebhookSignature("tok", "sandbox", payload)).toBe(
      false
    )
  })
})
