"use server"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationTremendousAccount } from "@/db/schema"
import { handleAction } from "@/lib/handleAction"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { encrypt, decrypt } from "@/lib/server/encryption"
import { AppError } from "@/lib/exceptions"
import {
  createTremendousWebhook,
  deleteTremendousWebhook,
  detectTremendousEnv,
  getTremendousCampaigns,
  listTremendousWebhooks,
} from "@/lib/server/tremendous/client"
import {
  executeTremendousPayout,
  getNextFirstOfMonthUtc,
} from "@/lib/server/tremendous/executeTremendousPayout"
import { getWebhookBaseUrl } from "@/lib/server/webhooks/getWebhookBaseUrl"
import { ActionResult } from "@/lib/types/organization/response"
import {
  getPayoutPreview,
  type PayoutPreview,
} from "@/lib/server/payout/previewPayout"

export type TremendousAccountStatus =
  | { connected: false }
  | {
      connected: true
      environment: "sandbox" | "production"
      campaignId: string | null
      campaigns: { id: string; name: string }[]
      webhookConnected: boolean
      autoPayoutEnabled: boolean
      nextPayoutAt: Date | string | null
      lastPayoutRunAt: Date | string | null
      lastPayoutError: string | null
    }

export async function connectTremendousApiKey(
  orgId: string,
  rawApiKey: string
) {
  return handleAction("connectTremendousApiKey", async () => {
    await getOrgAuth(orgId)
    const apiKey = rawApiKey.trim()
    if (!apiKey) {
      throw new AppError({ status: 400, toast: "API key is required." })
    }

    const campaigns = await getTremendousCampaigns(apiKey)
    const environment = detectTremendousEnv(apiKey)
    const webhookUrl = `${getWebhookBaseUrl()}/api/webhooks/tremendous/${orgId}`
    const webhookPath = `/api/webhooks/tremendous/${orgId}`

    // Tremendous only allows 1 webhook per org — never silently overwrite another app's webhook!
    let webhookId: string | null = null
    let encryptedWebhookSecret: string | null = null
    let webhookWarning: string | null = null

    try {
      const existing = await listTremendousWebhooks(apiKey)
      const currentAccount =
        await db.query.organizationTremendousAccount.findFirst({
          where: eq(organizationTremendousAccount.orgId, orgId),
        })

      const exactMatch = existing.find((w) => w.url === webhookUrl)
      const staleRefearnHook = existing.find(
        (w) => w.url !== webhookUrl && w.url.endsWith(webhookPath)
      )
      const thirdPartyHook = existing.find((w) => !w.url.endsWith(webhookPath))

      if (exactMatch && currentAccount?.encryptedWebhookSecret) {
        webhookId = exactMatch.id
      } else if (thirdPartyHook) {
        webhookWarning =
          "Another webhook is already configured in Tremendous, so RefearnApp skipped overwriting it."
      } else if (webhookUrl.startsWith("https://")) {
        // Delete our own stale webhook (old ngrok / changed domain / missing secret)
        if (exactMatch) {
          await deleteTremendousWebhook(apiKey, exactMatch.id)
        } else if (staleRefearnHook) {
          await deleteTremendousWebhook(apiKey, staleRefearnHook.id)
        }
        const created = await createTremendousWebhook(apiKey, webhookUrl)
        webhookId = created.id
        if (created.private_key) {
          encryptedWebhookSecret = encrypt(created.private_key)
        }
      } else {
        webhookWarning =
          "Webhook registration requires an HTTPS URL (use ngrok/Cloudflare Tunnel for local testing)."
      }
    } catch {
      webhookWarning =
        "API key connected, but webhook registration failed. You can reconnect after checking webhook settings."
    }

    const defaultCampaignId = campaigns[0]?.id ?? null

    await db
      .insert(organizationTremendousAccount)
      .values({
        orgId,
        encryptedApiKey: encrypt(apiKey),
        encryptedWebhookSecret,
        webhookId,
        campaignId: defaultCampaignId,
        environment,
        lastPayoutError: null,
      })
      .onConflictDoUpdate({
        target: organizationTremendousAccount.orgId,
        set: {
          encryptedApiKey: encrypt(apiKey),
          ...(encryptedWebhookSecret ? { encryptedWebhookSecret } : {}),
          ...(webhookId ? { webhookId } : {}),
          environment,
          lastPayoutError: null,
          updatedAt: new Date(),
        },
      })

    return {
      ok: true,
      data: {
        environment,
        campaigns,
        selectedCampaignId: defaultCampaignId,
        webhookConnected: Boolean(webhookId),
        webhookWarning,
      },
      toast: webhookWarning
        ? `Tremendous connected (${webhookWarning})`
        : "Tremendous connected successfully!",
    }
  })
}
export async function updateTremendousAutomationConfig(
  orgId: string,
  input: { campaignId?: string; autoPayoutEnabled?: boolean }
) {
  return handleAction("updateTremendousAutomationConfig", async () => {
    await getOrgAuth(orgId)
    const account = await db.query.organizationTremendousAccount.findFirst({
      where: eq(organizationTremendousAccount.orgId, orgId),
    })
    if (!account) {
      throw new AppError({
        status: 404,
        toast: "Connect a Tremendous API key first.",
      })
    }

    const updates: Partial<typeof organizationTremendousAccount.$inferInsert> =
      {
        updatedAt: new Date(),
      }
    if (input.campaignId !== undefined) {
      updates.campaignId = input.campaignId
    }
    if (input.autoPayoutEnabled !== undefined) {
      updates.autoPayoutEnabled = input.autoPayoutEnabled
      updates.nextPayoutAt = input.autoPayoutEnabled
        ? getNextFirstOfMonthUtc()
        : null
    }

    await db
      .update(organizationTremendousAccount)
      .set(updates)
      .where(eq(organizationTremendousAccount.orgId, orgId))

    return { ok: true, toast: "Tremendous automation settings saved." }
  })
}

export async function getTremendousAccountStatus(
  orgId: string
): Promise<ActionResult<TremendousAccountStatus>> {
  return handleAction("getTremendousAccountStatus", async () => {
    await getOrgAuth(orgId)
    const account = await db.query.organizationTremendousAccount.findFirst({
      where: eq(organizationTremendousAccount.orgId, orgId),
    })
    if (!account) {
      return { ok: true, data: { connected: false } }
    }

    let campaigns: { id: string; name: string }[] = []
    try {
      const apiKey = decrypt(account.encryptedApiKey)
      campaigns = await getTremendousCampaigns(apiKey)
    } catch {
      campaigns = []
    }

    return {
      ok: true,
      data: {
        connected: true,
        environment: account.environment,
        campaignId: account.campaignId,
        campaigns,
        webhookConnected: Boolean(account.webhookId),
        autoPayoutEnabled: account.autoPayoutEnabled,
        nextPayoutAt: account.nextPayoutAt,
        lastPayoutRunAt: account.lastPayoutRunAt,
        lastPayoutError: account.lastPayoutError,
      },
    }
  })
}

export async function runTremendousPayoutNow(orgId: string) {
  return handleAction("runTremendousPayoutNow", async () => {
    await getOrgAuth(orgId)
    const result = await executeTremendousPayout(orgId)

    if (result.status === "skipped_empty") {
      throw new AppError({
        status: 400,
        toast: "No eligible affiliates ready for Tremendous payout right now.",
      })
    }
    if (
      result.status === "config_error" ||
      result.status === "transient_error"
    ) {
      throw new AppError({
        status: 400,
        toast: result.error ?? "Tremendous payout failed.",
      })
    }

    return {
      ok: true,
      data: result,
      toast: result.failedCount
        ? `Sent ${result.count} payout(s) via Tremendous (${result.failedCount} failed — see Payout History)`
        : `Sent ${result.count} payout(s) via Tremendous`,
    }
  })
}

export async function disconnectTremendousApiKey(orgId: string) {
  return handleAction("disconnectTremendousApiKey", async () => {
    await getOrgAuth(orgId)
    const existing = await db.query.organizationTremendousAccount.findFirst({
      where: eq(organizationTremendousAccount.orgId, orgId),
    })
    if (existing?.webhookId) {
      try {
        await deleteTremendousWebhook(
          decrypt(existing.encryptedApiKey),
          existing.webhookId
        )
      } catch {
        // Best-effort cleanup so Disconnect still succeeds if key was revoked
      }
    }
    await db
      .delete(organizationTremendousAccount)
      .where(eq(organizationTremendousAccount.orgId, orgId))
    return { ok: true, toast: "Tremendous API key disconnected." }
  })
}

export async function previewTremendousPayout(
  orgId: string
): Promise<ActionResult<PayoutPreview>> {
  return handleAction("previewTremendousPayout", async () => {
    await getOrgAuth(orgId)
    const preview = await getPayoutPreview(orgId, "tremendous")
    return { ok: true, data: preview }
  })
}
