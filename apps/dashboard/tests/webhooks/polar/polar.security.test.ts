import { describe, it, expect } from "vitest"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationPolarAccount } from "@/db/schema"
import { createPolarScenario, createTestOrg } from "../../helpers/factories"
import {
  buildOrder,
  orderPaid,
  polarEvent,
} from "../../helpers/polar/polarEvents"
import { sendPolarEvent } from "../../helpers/polar/sendPolar"
import { signPolar, newStandardSecret } from "../../helpers/polar/sign"
import { invoicesByTx, referralsByOrg } from "../../helpers/queries"

describe("polar webhook: configuration & signature", () => {
  it("404 when the org has no Polar account connected", async () => {
    const { org } = await createTestOrg()
    const res = await sendPolarEvent(org.id, orderPaid(buildOrder()), {
      secret: newStandardSecret(),
    })
    expect(res.status).toBe(404)
    expect(res.json?.error).toBe("ACCOUNT_NOT_FOUND")
  })

  it("404 for an org id that does not exist", async () => {
    const res = await sendPolarEvent(
      "org_does_not_exist",
      orderPaid(buildOrder()),
      { secret: newStandardSecret() }
    )
    expect(res.status).toBe(404)
  })

  it("403 when the signature headers are missing", async () => {
    const s = await createPolarScenario()
    const res = await sendPolarEvent(s.orgId, orderPaid(buildOrder()), {
      headers: {},
    })
    expect(res.status).toBe(403)
    expect(res.json?.error).toBe("INVALID_SIGNATURE")
  })

  it("403 when signed with the wrong secret", async () => {
    const s = await createPolarScenario()
    const res = await sendPolarEvent(s.orgId, orderPaid(buildOrder()), {
      secret: newStandardSecret(),
    })
    expect(res.status).toBe(403)
  })

  it("403 when the body was changed after signing (tampering)", async () => {
    const s = await createPolarScenario()
    const original = JSON.stringify(orderPaid(buildOrder({ net_amount: 1000 })))
    const tampered = JSON.stringify(
      orderPaid(buildOrder({ net_amount: 999999 }))
    )
    const res = await sendPolarEvent(s.orgId, null, {
      rawBody: tampered,
      headers: signPolar(original, s.secret),
    })
    expect(res.status).toBe(403)
  })

  it("403 when the timestamp is too old (replay protection)", async () => {
    const s = await createPolarScenario()
    const body = JSON.stringify(orderPaid(buildOrder()))
    const stale = signPolar(body, s.secret, {
      timestamp: new Date(Date.now() - 10 * 60_000),
    })
    const res = await sendPolarEvent(s.orgId, null, {
      rawBody: body,
      headers: stale,
    })
    expect(res.status).toBe(403)
  })

  it("403 when one org's secret is used against another org's endpoint", async () => {
    const a = await createPolarScenario()
    const b = await createPolarScenario()
    const res = await sendPolarEvent(b.orgId, orderPaid(buildOrder()), {
      secret: a.secret,
    })
    expect(res.status).toBe(403)
  })

  it("writes nothing when the signature is invalid", async () => {
    const s = await createPolarScenario()
    const order = buildOrder({ metadata: s.affiliateMetadata() })
    await sendPolarEvent(s.orgId, orderPaid(order), {
      secret: newStandardSecret(),
    })
    expect(await invoicesByTx(order.id)).toHaveLength(0)
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })

  it("500 SECRET_UNREADABLE when the stored secret cannot be decrypted", async () => {
    const s = await createPolarScenario()
    await db
      .update(organizationPolarAccount)
      .set({ encryptedWebhookSecret: "v1:bad:bad:bad" })
      .where(eq(organizationPolarAccount.orgId, s.orgId))
    const res = await sendPolarEvent(s.orgId, orderPaid(buildOrder()), {
      secret: s.secret,
    })
    expect(res.status).toBe(500)
    expect(res.json?.error).toBe("SECRET_UNREADABLE")
  })

  it.each(["standard", "legacy"] as const)(
    "accepts a valid %s-format secret",
    async (style) => {
      const s = await createPolarScenario({ secretStyle: style })
      const order = buildOrder({ metadata: s.affiliateMetadata() })
      const res = await sendPolarEvent(s.orgId, orderPaid(order), {
        secret: s.secret,
      })
      expect(res.status).toBe(200)
      expect(await invoicesByTx(order.id)).toHaveLength(1)
    }
  )

  it("acknowledges unknown event types with 200 and writes nothing", async () => {
    const s = await createPolarScenario()
    const res = await sendPolarEvent(
      s.orgId,
      polarEvent("checkout.created", { id: "chk_1" }),
      { secret: s.secret }
    )
    expect(res.status).toBe(200)
    expect(res.json).toMatchObject({ received: true })
    expect(await referralsByOrg(s.orgId)).toHaveLength(0)
  })
})
