import crypto from "node:crypto"
import { NextResponse } from "next/server"
import { and, eq, lte } from "drizzle-orm"
import { db } from "@/db/drizzle"
import {
  organizationPaypalAccount,
  organizationTremendousAccount,
} from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import {
  executeTremendousPayout,
  getNextFirstOfMonthUtc,
} from "@/lib/server/tremendous/executeTremendousPayout"
import { executePaypalPayout } from "@/lib/server/paypal/executePaypalPayout"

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
  const nextMonth = getNextFirstOfMonthUtc(now)

  const [dueTremendous, duePaypal] = await Promise.all([
    db
      .update(organizationTremendousAccount)
      .set({ nextPayoutAt: nextMonth, updatedAt: now })
      .where(
        and(
          eq(organizationTremendousAccount.autoPayoutEnabled, true),
          lte(organizationTremendousAccount.nextPayoutAt, now)
        )
      )
      .returning({ orgId: organizationTremendousAccount.orgId }),
    db
      .update(organizationPaypalAccount)
      .set({ nextPayoutAt: nextMonth, updatedAt: now })
      .where(
        and(
          eq(organizationPaypalAccount.autoPayoutEnabled, true),
          lte(organizationPaypalAccount.nextPayoutAt, now)
        )
      )
      .returning({ orgId: organizationPaypalAccount.orgId }),
  ])

  const results: Array<Record<string, unknown>> = []

  for (const { orgId } of dueTremendous) {
    const result = await executeTremendousPayout(orgId)
    results.push({ provider: "tremendous", orgId, ...result })
    // Roll back only on transient 5xx/network errors so tomorrow's tick retries
    if (result.status === "transient_error") {
      await db
        .update(organizationTremendousAccount)
        .set({ nextPayoutAt: now, updatedAt: new Date() })
        .where(eq(organizationTremendousAccount.orgId, orgId))
    }
  }

  for (const { orgId } of duePaypal) {
    const result = await executePaypalPayout(orgId)
    results.push({ provider: "paypal", orgId, ...result })
    if (result.status === "transient_error") {
      await db
        .update(organizationPaypalAccount)
        .set({ nextPayoutAt: now, updatedAt: new Date() })
        .where(eq(organizationPaypalAccount.orgId, orgId))
    }
  }

  return NextResponse.json({
    ok: true,
    checked: dueTremendous.length + duePaypal.length,
    results,
  })
})
