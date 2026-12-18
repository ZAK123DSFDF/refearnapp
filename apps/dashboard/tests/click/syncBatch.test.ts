import { describe, it, expect, beforeEach, vi } from "vitest"
import { NextRequest } from "next/server"
import { POST } from "@/app/api/internal/sync-batch/route"
import {
  createAffiliate,
  createLink,
  createTestOrg,
  newId,
} from "../helpers/factories"
import { clicksByLink, referralsByOrg } from "../helpers/queries"

const SECRET = process.env.INTERNAL_SECRET || "test_internal_secret"

async function postSyncBatch(body: unknown, secret: string | null = SECRET) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  }
  if (secret !== null) headers["x-internal-secret"] = secret

  const req = new NextRequest("http://localhost/api/internal/sync-batch", {
    method: "POST",
    body: JSON.stringify(body),
    headers,
  })
  const res = await POST(req, {} as any)
  const json = await res.json().catch(() => null)
  return { status: res.status, json }
}

function makeAggKey(o: {
  code: string
  orgId: string
  date?: string
  hour?: number
  host?: string
  referrer?: string
  deviceType?: string
  browser?: string
  os?: string
  url?: string
}) {
  return [
    o.code,
    o.orgId,
    o.date ?? "2026-12-17",
    o.hour ?? 14,
    o.host ?? "acme.test",
    o.referrer ?? "x.com",
    o.deviceType ?? "desktop",
    o.browser ?? "Chrome",
    o.os ?? "Windows",
    o.url ?? "https://acme.test/pricing",
  ].join(":::")
}

describe("POST /api/internal/sync-batch", () => {
  beforeEach(() => {
    vi.stubEnv("INTERNAL_SECRET", SECRET)
  })

  it("rejects missing or wrong x-internal-secret with 401", async () => {
    expect((await postSyncBatch({ batch: {}, leads: {} }, null)).status).toBe(
      401
    )
    expect(
      (await postSyncBatch({ batch: {}, leads: {} }, "wrong")).status
    ).toBe(401)
  })

  it("inserts aggregated click rows into affiliate_click", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    const key = makeAggKey({
      code: link.id,
      orgId: org.id,
      date: "2026-12-17",
      hour: 9,
      referrer: "google.com",
      deviceType: "mobile",
      browser: "Safari",
      os: "iOS",
    })

    const res = await postSyncBatch({
      batch: { [key]: "7" },
      leads: {},
      syncId: newId("sync"),
    })

    expect(res.status).toBe(200)
    const rows = await clicksByLink(link.id)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      affiliateLinkId: link.id,
      clickCount: 7,
      referrer: "google.com",
      deviceType: "mobile",
      browser: "Safari",
      os: "iOS",
    })
    expect(rows[0].createdAt.toISOString()).toBe("2026-12-17T09:00:00.000Z")
  })

  it("filters out deleted/unknown links without failing valid links in the same batch", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    const validKey = makeAggKey({ code: link.id, orgId: org.id })
    const deletedKey = makeAggKey({ code: "deleted_link_id", orgId: org.id })
    const malformedKey = "broken:::key"

    const res = await postSyncBatch({
      batch: { [validKey]: "2", [deletedKey]: "5", [malformedKey]: "1" },
      leads: {},
      syncId: newId("sync"),
    })

    expect(res.status).toBe(200)
    expect(await clicksByLink(link.id)).toHaveLength(1)
  })

  it("is idempotent per syncId for both clicks and leads", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)
    const syncId = newId("sync")

    const payload = {
      batch: { [makeAggKey({ code: link.id, orgId: org.id })]: "3" },
      leads: { [org.id]: [`Lead@Example.com:::${link.id}`] },
      syncId,
    }

    expect((await postSyncBatch(payload)).status).toBe(200)
    expect((await postSyncBatch(payload)).status).toBe(200)

    expect(await clicksByLink(link.id)).toHaveLength(1)
    const refs = await referralsByOrg(org.id)
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({
      affiliateId: aff.id,
      affiliateLinkId: link.id,
      signupEmail: "lead@example.com",
    })
  })

  it("ignores leads whose link belongs to a different organization", async () => {
    const orgA = (await createTestOrg()).org
    const orgB = (await createTestOrg()).org
    const affB = await createAffiliate(orgB.id)
    const linkB = await createLink(orgB.id, affB.id)

    const res = await postSyncBatch({
      batch: {},
      leads: { [orgA.id]: [`buyer@example.com:::${linkB.id}`] },
      syncId: newId("sync"),
    })

    expect(res.status).toBe(200)
    expect(await referralsByOrg(orgA.id)).toHaveLength(0)
    expect(await referralsByOrg(orgB.id)).toHaveLength(0)
  })
  it("skips malformed lead entries and creates unconverted referrals with zeroed totals", async () => {
    const { org } = await createTestOrg()
    const aff = await createAffiliate(org.id)
    const link = await createLink(org.id, aff.id)

    const res = await postSyncBatch({
      batch: {},
      leads: {
        [org.id]: [
          "malformed-no-separator",
          ":::" + link.id,
          "missing-code:::",
          `Valid.Lead@Example.COM:::${link.id}`,
        ],
      },
      syncId: newId("sync"),
    })

    expect(res.status).toBe(200)
    const refs = await referralsByOrg(org.id)
    expect(refs).toHaveLength(1)
    expect(refs[0]).toMatchObject({
      organizationId: org.id,
      affiliateId: aff.id,
      affiliateLinkId: link.id,
      signupEmail: "valid.lead@example.com",
      totalRevenue: "0.00",
      commissionEarned: "0.00",
      convertedAt: null,
      isSeenByAffiliate: false,
    })
  })
})
