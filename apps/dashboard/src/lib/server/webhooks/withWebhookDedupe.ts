import { NextResponse } from "next/server"
import { and, eq, isNull, lt } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { processedWebhookEvents, PaymentProvider } from "@/db/schema"

// A claim that was never completed is treated as dead after this long
const STALE_CLAIM_MS = 10 * 60 * 1000

export type ClaimResult = "claimed" | "duplicate" | "in_progress"

const same = (provider: PaymentProvider, eventId: string) =>
  and(
    eq(processedWebhookEvents.provider, provider),
    eq(processedWebhookEvents.eventId, eventId)
  )

export async function claimWebhookEvent(
  provider: PaymentProvider,
  eventId: string
): Promise<ClaimResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const [inserted] = await db
      .insert(processedWebhookEvents)
      .values({ provider, eventId })
      .onConflictDoNothing()
      .returning({ id: processedWebhookEvents.id })
    if (inserted) return "claimed"

    const existing = await db.query.processedWebhookEvents.findFirst({
      where: same(provider, eventId),
    })
    if (!existing) continue // released between the two queries, try again
    if (existing.completedAt) return "duplicate"

    // Still running, unless the worker that claimed it died
    const [taken] = await db
      .update(processedWebhookEvents)
      .set({ claimedAt: new Date() })
      .where(
        and(
          eq(processedWebhookEvents.id, existing.id),
          isNull(processedWebhookEvents.completedAt),
          lt(
            processedWebhookEvents.claimedAt,
            new Date(Date.now() - STALE_CLAIM_MS)
          )
        )
      )
      .returning({ id: processedWebhookEvents.id })
    return taken ? "claimed" : "in_progress"
  }
  return "in_progress"
}

export const completeWebhookEvent = (
  provider: PaymentProvider,
  eventId: string
) =>
  db
    .update(processedWebhookEvents)
    .set({ completedAt: new Date() })
    .where(same(provider, eventId))

export const releaseWebhookEvent = (
  provider: PaymentProvider,
  eventId: string
) =>
  db
    .delete(processedWebhookEvents)
    .where(
      and(same(provider, eventId), isNull(processedWebhookEvents.completedAt))
    )

export async function withWebhookDedupe(
  provider: PaymentProvider,
  eventId: string,
  run: () => Promise<NextResponse | Response>
): Promise<NextResponse | Response> {
  const claim = await claimWebhookEvent(provider, eventId)

  if (claim === "duplicate") {
    return NextResponse.json(
      { received: true, ok: true, duplicate: true },
      { status: 200 }
    )
  }
  if (claim === "in_progress") {
    // 409 so the provider retries later, in case the first delivery dies
    return NextResponse.json(
      { received: false, status: "in_progress" },
      { status: 409 }
    )
  }

  let response: NextResponse | Response
  try {
    response = await run()
  } catch (err) {
    await releaseWebhookEvent(provider, eventId).catch(() => {})
    throw err // handleRoute turns this into a 5xx and the provider retries
  }

  // If this fails the claim stays held: safe direction (no double pay)
  await completeWebhookEvent(provider, eventId)
  return response
}
