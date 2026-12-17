import { describe, it, expect, beforeEach } from "vitest"
import { createPaddleScenario, type PaddleScenario } from "../../helpers/factories"
import { buildTransaction, paddleEvent } from "../../helpers/paddle/paddleEvents"
import { sendPaddleEvent } from "../../helpers/paddle/sendPaddle"
import { paddleH1 } from "../../helpers/paddle/sign"
import { invoicesByTx } from "../../helpers/queries"

describe("paddle webhook security", () => {
  let s: PaddleScenario
  let tx: ReturnType<typeof buildTransaction>
  let event: ReturnType<typeof paddleEvent>
  beforeEach(async () => {
    s = await createPaddleScenario()
    tx = buildTransaction({ customData: s.customData() })
    event = paddleEvent("transaction.completed", tx)
  })

  it("rejects a request without the signature header (400)", async () => {
    const res = await sendPaddleEvent(s.orgId, event)
    expect(res.status).toBe(400)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("rejects an org without a Paddle account (404)", async () => {
    const other = await createPaddleScenario({ withPaddleAccount: false })
    const res = await sendPaddleEvent(other.orgId, event, { secret: s.secret })
    expect(res.status).toBe(404)
  })

  it("rejects a wrong secret (401)", async () => {
    const res = await sendPaddleEvent(s.orgId, event, { secret: "wrong_secret" })
    expect(res.status).toBe(401)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("rejects a body that was changed after signing (401)", async () => {
    const body = JSON.stringify(event)
    const ts = Math.floor(Date.now() / 1000)
    const res = await sendPaddleEvent(s.orgId, event, {
      rawBody: body.replace('"USD"', '"EUR"'),
      headers: {
        "paddle-signature": `ts=${ts};h1=${paddleH1(body, s.secret, ts)}`,
      },
    })
    expect(res.status).toBe(401)
  })

  it("rejects a stale timestamp (replay protection)", async () => {
    const res = await sendPaddleEvent(s.orgId, event, {
      secret: s.secret,
      timestamp: Math.floor(Date.now() / 1000) - 3600,
    })
    expect(res.status).toBe(401)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(0)
  })

  it("rejects a malformed header (401)", async () => {
    const res = await sendPaddleEvent(s.orgId, event, {
      headers: { "paddle-signature": "garbage" },
    })
    expect(res.status).toBe(401)
  })

  it("accepts two h1 values when one is valid (secret rotation)", async () => {
    const body = JSON.stringify(event)
    const ts = Math.floor(Date.now() / 1000)
    const res = await sendPaddleEvent(s.orgId, event, {
      headers: {
        "paddle-signature": `ts=${ts};h1=${"0".repeat(64)};h1=${paddleH1(body, s.secret, ts)}`,
      },
    })
    expect(res.status).toBe(200)
    expect(await invoicesByTx(tx.id, "paddle")).toHaveLength(1)
  })

  it("an unknown event type is acknowledged and ignored", async () => {
    const res = await sendPaddleEvent(
      s.orgId,
      paddleEvent("customer.updated", { id: "ctm_x" }),
      { secret: s.secret }
    )
    expect(res.status).toBe(200)
  })

  it("a signed but non-JSON body is a 400, not a retry-forever 500", async () => {
    const body = "not json"
    const ts = Math.floor(Date.now() / 1000)
    const res = await sendPaddleEvent(s.orgId, null, {
      rawBody: body,
      headers: {
        "paddle-signature": `ts=${ts};h1=${paddleH1(body, s.secret, ts)}`,
      },
    })
    expect(res.status).toBe(400)
  })
})
