import { describe, it, expect } from "vitest"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { processedWebhookEvents } from "@/db/schema"
import {
  claimWebhookEvent,
  completeWebhookEvent,
  releaseWebhookEvent,
} from "@/lib/server/webhooks/withWebhookDedupe"
import { newId } from "../helpers/factories"

describe("claimWebhookEvent", () => {
  it("first claim wins, a second is in_progress, then duplicate once completed", async () => {
    const id = newId("evt")
    expect(await claimWebhookEvent("stripe", id)).toBe("claimed")
    expect(await claimWebhookEvent("stripe", id)).toBe("in_progress")
    await completeWebhookEvent("stripe", id)
    expect(await claimWebhookEvent("stripe", id)).toBe("duplicate")
  })

  it("a released claim can be claimed again", async () => {
    const id = newId("evt")
    await claimWebhookEvent("stripe", id)
    await releaseWebhookEvent("stripe", id)
    expect(await claimWebhookEvent("stripe", id)).toBe("claimed")
  })

  it("release never removes a completed event", async () => {
    const id = newId("evt")
    await claimWebhookEvent("stripe", id)
    await completeWebhookEvent("stripe", id)
    await releaseWebhookEvent("stripe", id)
    expect(await claimWebhookEvent("stripe", id)).toBe("duplicate")
  })

  it("takes over a claim whose worker died (older than 10 minutes)", async () => {
    const id = newId("evt")
    await claimWebhookEvent("stripe", id)
    await db
      .update(processedWebhookEvents)
      .set({ claimedAt: new Date(Date.now() - 11 * 60_000) })
      .where(eq(processedWebhookEvents.eventId, id))
    expect(await claimWebhookEvent("stripe", id)).toBe("claimed")
    expect(await claimWebhookEvent("stripe", id)).toBe("in_progress")
  })

  it("the same event id under another provider is independent", async () => {
    const id = newId("evt")
    expect(await claimWebhookEvent("stripe", id)).toBe("claimed")
    expect(await claimWebhookEvent("paddle", id)).toBe("claimed")
  })
})
