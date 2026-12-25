import crypto from "node:crypto"
import { NextResponse } from "next/server"
import { and, eq, lte } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationTremendousAccount } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import {
  executeTremendousPayout,
  getNextFirstOfMonthUtc,
  type ExecuteTremendousResult,
} from "@/lib/server/tremendous/executeTremendousPayout"

function isValidInternalSecret(provided: string | null): boolean {
  const expected = process.env.INTERNAL_SECRET
  if (!provided || !expected) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(expected)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export const POST = handleRoute("Auto Payouts Cron", async (req) => {
  if (!isValidInternalSecret(req.headers.get("x-internal-secret"))) {
    throw new AppError({
      error: "UNAUTHORIZED",
      status: 401,
      toast: "Invalid internal secret",
    })
  }

  const now = new Date()
  const dueOrgs = await db
    .select({ orgId: organizationTremendousAccount.orgId })
    .from(organizationTremendousAccount)
    .where(
      and(
        eq(organizationTremendousAccount.autoPayoutEnabled, true),
        lte(organizationTremendousAccount.nextPayoutAt, now)
      )
    )

  if (dueOrgs.length === 0) {
    return NextResponse.json({ ok: true, checked: 0, results: [] })
  }

  const results: Array<{ orgId: string } & ExecuteTremendousResult> = []
  const nextMonth = getNextFirstOfMonthUtc(now)

  for (const { orgId } of dueOrgs) {
    const result = await executeTremendousPayout(orgId)
    results.push({ orgId, ...result })

    // Advance nextPayoutAt on success, empty cycle, or config error (401/402)
    // so we don't spam the org every day; keep it due on transient 5xx/network errors.
    if (result.status !== "transient_error") {
      await db
        .update(organizationTremendousAccount)
        .set({ nextPayoutAt: nextMonth, updatedAt: new Date() })
        .where(eq(organizationTremendousAccount.orgId, orgId))
    }
  }

  return NextResponse.json({
    ok: true,
    checked: dueOrgs.length,
    results,
  })
})
