import { serve } from "@upstash/workflow/nextjs"
import { redis } from "@/lib/redis"

export const { POST } = serve(
  async (context: any) => {
    const internalSecret = process.env.INTERNAL_SECRET
    const originUrl = process.env.NEXT_PUBLIC_REDIRECTION_URL

    // 1. Auth check is fine here (it uses headers, which are constant)
    if (context.headers.get("x-internal-secret") !== internalSecret) {
      return new Response("Unauthorized", { status: 401 })
    }

    const { cron } = context.requestPayload

    if (cron === "*/10 * * * *") {
      const discovery = await context.run("check-redis-for-data", async () => {
        const clickExists = await redis.exists("sync_batch")
        const [_, keys] = await redis.scan(0, {
          match: "sync:leads:*",
          count: 100,
        })
        return { clickExists, leadKeysFound: keys }
      })
      if (!discovery.clickExists && discovery.leadKeysFound.length === 0) return

      await context.run("execute-sync", async () => {
        // Stable per workflow run, so a retried step reuses the same ids
        const processingKey = `sync_proc_${context.workflowRunId}`
        const syncId = `sync_${context.workflowRunId}`

        // Retry-safe: RENAMENX never overwrites an existing processing key
        if (await redis.exists("sync_batch")) {
          try {
            await redis.renamenx("sync_batch", processingKey)
          } catch {
            // another run took the batch first
          }
        }

        const clickBatch: Record<string, string> = {}
        const hasClicks = (await redis.exists(processingKey)) === 1
        if (hasClicks) {
          let cursor = "0"
          do {
            const [nextCursor, items] = await redis.hscan(
              processingKey,
              cursor,
              { count: 500 }
            )
            cursor = nextCursor
            for (let i = 0; i < items.length; i += 2) {
              clickBatch[String(items[i])] = String(items[i + 1])
            }
          } while (cursor !== "0")
        }

        const leadData: Record<string, string[]> = {}
        const sentLeads: Record<string, string[]> = {}
        for (const key of discovery.leadKeysFound) {
          const leads = await redis.smembers(key)
          if (leads.length === 0) continue
          const orgId = key.split(":")[2]
          leadData[orgId] = [...(leadData[orgId] ?? []), ...leads]
          sentLeads[key] = leads
        }

        if (!hasClicks && Object.keys(leadData).length === 0) {
          return { success: true, syncId, empty: true }
        }

        const response = await fetch(`${originUrl}/api/internal/sync-batch`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-internal-secret": internalSecret!,
            "x-sync-id": syncId,
          },
          body: JSON.stringify({ batch: clickBatch, leads: leadData, syncId }),
        })

        if (!response.ok) throw new Error(`VPS Sync failed: ${response.status}`)

        // Cleanup: remove only what was sent
        const pipeline = redis.pipeline()
        if (hasClicks) pipeline.del(processingKey)
        for (const [key, leads] of Object.entries(sentLeads)) {
          pipeline.srem(key, ...(leads as [string, ...string[]]))
        }
        await pipeline.exec()

        return { success: true, syncId }
      })
    } // 👈 this closing brace was missing

    // --- MIDNIGHT TASKS ---
    if (cron === "0 0 * * *") {
      await context.run("seed-rates", async () => {
        const response = await fetch(`${originUrl}/api/internal/seed-rates`, {
          method: "POST",
          headers: { "x-internal-secret": internalSecret! },
        })
        if (!response.ok) throw new Error("Seed rates failed")
      })
    }
  },
  { baseUrl: process.env.NEXT_PUBLIC_REDIRECTION_URL, receiver: undefined }
)
