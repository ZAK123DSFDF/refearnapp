import { db } from "@/db/drizzle"
import { affiliateClick, affiliateLink, referrals } from "@/db/schema"
import { inArray } from "drizzle-orm"
import { NextResponse } from "next/server"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { redis } from "@/lib/redis"

export const POST = handleRoute("Sync Click Batch", async (req) => {
  // 1. Security Check
  if (req.headers.get("x-internal-secret") !== process.env.INTERNAL_SECRET) {
    throw new AppError({
      error: "UNAUTHORIZED",
      toast: "Invalid sync secret",
      status: 401,
    })
  }

  const { batch, leads, syncId } = (await req.json()) as {
    batch: Record<string, string>
    leads: Record<string, string[]>
    syncId?: string
  }

  // Separate markers so a retry only redoes the part that did not finish
  const clicksDoneKey = syncId ? `processed:${syncId}:clicks` : null
  const leadsDoneKey = syncId ? `processed:${syncId}:leads` : null

  // --- PART A: PROCESS CLICKS ---
  const clicksAlreadyDone = clicksDoneKey
    ? Boolean(await redis.get(clicksDoneKey))
    : false

  if (!clicksAlreadyDone && batch && Object.keys(batch).length > 0) {
    const clickEntries = Object.entries(batch).flatMap(([key, count]) => {
      const p = key.split(":::")
      const createdAt = new Date(
        `${p[2]}T${(p[3] ?? "0").padStart(2, "0")}:00:00Z`
      )
      if (!p[0] || Number.isNaN(createdAt.getTime())) {
        console.warn(`⚠️ Click sync: skipping malformed key ${key}`)
        return []
      }
      return [
        {
          affiliateLinkId: p[0],
          clickCount: Number(count),
          referrer: p[5],
          deviceType: p[6],
          browser: p[7],
          os: p[8],
          createdAt,
        },
      ]
    })

    // Clicks for deleted links would violate the foreign key and block the batch
    const codes = [...new Set(clickEntries.map((c) => c.affiliateLinkId))]
    const existing = codes.length
      ? await db
          .select({ id: affiliateLink.id })
          .from(affiliateLink)
          .where(inArray(affiliateLink.id, codes))
      : []
    const validIds = new Set(existing.map((l) => l.id))

    const rows = clickEntries.filter((c) => {
      const ok = validIds.has(c.affiliateLinkId)
      if (!ok)
        console.warn(`⚠️ Click sync: link ${c.affiliateLinkId} not found`)
      return ok
    })

    if (rows.length > 0) await db.insert(affiliateClick).values(rows)
    if (clicksDoneKey) await redis.set(clicksDoneKey, "true", { ex: 3600 })
  }

  // --- PART B: PROCESS LEADS (SIGNUPS) ---
  const leadsAlreadyDone = leadsDoneKey
    ? Boolean(await redis.get(leadsDoneKey))
    : false

  if (!leadsAlreadyDone && leads && Object.keys(leads).length > 0) {
    for (const [organizationId, leadEntries] of Object.entries(leads)) {
      for (const entry of leadEntries) {
        const [email, code] = entry.split(":::")
        if (!email || !code) {
          console.warn(`⚠️ Lead sync: skipping malformed entry ${entry}`)
          continue
        }

        const link = await db.query.affiliateLink.findFirst({
          where: (t, { and, eq }) =>
            and(eq(t.id, code), eq(t.organizationId, organizationId)),
        })

        if (link) {
          await db
            .insert(referrals)
            .values({
              organizationId,
              affiliateId: link.affiliateId,
              affiliateLinkId: link.id,
              signupEmail: email.toLowerCase(),
              signedAt: new Date(),
              totalRevenue: "0.00",
              commissionEarned: "0.00",
              isSeenByAffiliate: false,
            })
            .onConflictDoNothing()
        } else {
          console.warn(
            `⚠️ Lead sync: Link code ${code} not found for org ${organizationId}`
          )
        }
      }
    }
    if (leadsDoneKey) await redis.set(leadsDoneKey, "true", { ex: 3600 })
  }

  return NextResponse.json({ ok: true })
})
