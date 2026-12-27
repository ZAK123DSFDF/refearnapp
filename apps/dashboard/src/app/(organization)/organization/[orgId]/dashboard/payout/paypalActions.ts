"use server"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationPaypalAccount } from "@/db/schema"
import { handleAction } from "@/lib/handleAction"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { decrypt, encrypt } from "@/lib/server/encryption"
import { AppError } from "@/lib/exceptions"
import { ActionResult } from "@/lib/types/organization/response"
import { getWebhookBaseUrl } from "@/lib/server/webhooks/getWebhookBaseUrl"
import {
  createPaypalWebhook,
  deletePaypalWebhook,
  getPaypalAccessToken,
  listPaypalWebhooks,
  PaypalEnv,
} from "@/lib/server/paypal/client"
import { executePaypalPayout } from "@/lib/server/paypal/executePaypalPayout"
import { getNextFirstOfMonthUtc } from "@/lib/server/tremendous/executeTremendousPayout"
import {
  getPayoutPreview,
  type PayoutPreview,
} from "@/lib/server/payout/previewPayout"

export type PaypalAccountStatus =
  | { connected: false }
  | {
      connected: true
      environment: PaypalEnv
      webhookConnected: boolean
      autoPayoutEnabled: boolean
      nextPayoutAt: Date | string | null
      lastPayoutRunAt: Date | string | null
      lastPayoutError: string | null
    }

export async function connectPaypalApiKey(
  orgId: string,
  input: {
    clientId: string
    clientSecret: string
    environment: PaypalEnv
  }
) {
  return handleAction("connectPaypalApiKey", async () => {
    await getOrgAuth(orgId)
    const clientId = input.clientId.trim()
    const clientSecret = input.clientSecret.trim()
    const environment: PaypalEnv =
      input.environment === "production" ? "production" : "sandbox"

    if (!clientId || !clientSecret) {
      throw new AppError({
        status: 400,
        toast: "PayPal Client ID and Client Secret are required.",
      })
    }

    // 1. Validate credentials immediately
    const accessToken = await getPaypalAccessToken(
      clientId,
      clientSecret,
      environment
    )

    // 2. Register or refresh RefearnApp's own webhook (never touch third-party hooks)
    const webhookPath = `/api/webhooks/paypal/${orgId}`
    const webhookUrl = `${getWebhookBaseUrl()}${webhookPath}`
    let webhookId: string | null = null
    let webhookWarning: string | null = null

    try {
      const existing = await listPaypalWebhooks(accessToken, environment)
      const exactMatch = existing.find((w) => w.url === webhookUrl)
      const staleRefearnHook = existing.find(
        (w) => w.url !== webhookUrl && w.url.endsWith(webhookPath)
      )

      if (exactMatch) {
        webhookId = exactMatch.id
      } else if (webhookUrl.startsWith("https://")) {
        if (staleRefearnHook) {
          await deletePaypalWebhook(
            accessToken,
            environment,
            staleRefearnHook.id
          )
        }
        const created = await createPaypalWebhook(
          accessToken,
          environment,
          webhookUrl
        )
        webhookId = created.id
      } else {
        webhookWarning =
          "Webhook registration requires an HTTPS URL (use ngrok/Cloudflare Tunnel for local testing)."
      }
    } catch {
      webhookWarning =
        "PayPal connected, but webhook registration failed. Ensure your app has Payouts enabled."
    }

    await db
      .insert(organizationPaypalAccount)
      .values({
        orgId,
        encryptedClientId: encrypt(clientId),
        encryptedClientSecret: encrypt(clientSecret),
        webhookId,
        environment,
        lastPayoutError: null,
      })
      .onConflictDoUpdate({
        target: organizationPaypalAccount.orgId,
        set: {
          encryptedClientId: encrypt(clientId),
          encryptedClientSecret: encrypt(clientSecret),
          webhookId,
          environment,
          lastPayoutError: null,
          updatedAt: new Date(),
        },
      })

    return {
      ok: true,
      data: {
        environment,
        webhookConnected: Boolean(webhookId),
        webhookWarning,
      },
      toast: webhookWarning
        ? `PayPal connected (${webhookWarning})`
        : "PayPal Payouts API connected successfully!",
    }
  })
}

export async function updatePaypalAutomationConfig(
  orgId: string,
  input: { autoPayoutEnabled: boolean }
) {
  return handleAction("updatePaypalAutomationConfig", async () => {
    await getOrgAuth(orgId)
    const account = await db.query.organizationPaypalAccount.findFirst({
      where: eq(organizationPaypalAccount.orgId, orgId),
    })
    if (!account) {
      throw new AppError({
        status: 404,
        toast: "Connect PayPal API credentials first.",
      })
    }

    await db
      .update(organizationPaypalAccount)
      .set({
        autoPayoutEnabled: input.autoPayoutEnabled,
        nextPayoutAt: input.autoPayoutEnabled ? getNextFirstOfMonthUtc() : null,
        updatedAt: new Date(),
      })
      .where(eq(organizationPaypalAccount.orgId, orgId))

    return { ok: true, toast: "PayPal automation settings saved." }
  })
}

export async function getPaypalAccountStatus(
  orgId: string
): Promise<ActionResult<PaypalAccountStatus>> {
  return handleAction("getPaypalAccountStatus", async () => {
    await getOrgAuth(orgId)
    const account = await db.query.organizationPaypalAccount.findFirst({
      where: eq(organizationPaypalAccount.orgId, orgId),
    })
    if (!account) {
      return { ok: true, data: { connected: false } }
    }

    return {
      ok: true,
      data: {
        connected: true,
        environment: account.environment,
        webhookConnected: Boolean(account.webhookId),
        autoPayoutEnabled: account.autoPayoutEnabled,
        nextPayoutAt: account.nextPayoutAt,
        lastPayoutRunAt: account.lastPayoutRunAt,
        lastPayoutError: account.lastPayoutError,
      },
    }
  })
}

export async function runPaypalPayoutNow(orgId: string) {
  return handleAction("runPaypalPayoutNow", async () => {
    await getOrgAuth(orgId)
    const result = await executePaypalPayout(orgId)

    if (result.status === "skipped_empty") {
      throw new AppError({
        status: 400,
        toast: "No eligible affiliates ready for PayPal payout right now.",
      })
    }
    if (
      result.status === "config_error" ||
      result.status === "transient_error"
    ) {
      throw new AppError({
        status: 400,
        toast: result.error ?? "PayPal payout failed.",
      })
    }

    return {
      ok: true,
      data: result,
      toast: `Sent ${result.count} payout(s) via PayPal (${result.paypalBatchId})`,
    }
  })
}

export async function disconnectPaypalApiKey(orgId: string) {
  return handleAction("disconnectPaypalApiKey", async () => {
    await getOrgAuth(orgId)
    const existing = await db.query.organizationPaypalAccount.findFirst({
      where: eq(organizationPaypalAccount.orgId, orgId),
    })
    if (existing?.webhookId) {
      try {
        const token = await getPaypalAccessToken(
          decrypt(existing.encryptedClientId),
          decrypt(existing.encryptedClientSecret),
          existing.environment
        )
        await deletePaypalWebhook(
          token,
          existing.environment,
          existing.webhookId
        )
      } catch {
        // Best-effort cleanup if credentials were revoked
      }
    }

    await db
      .delete(organizationPaypalAccount)
      .where(eq(organizationPaypalAccount.orgId, orgId))
    return { ok: true, toast: "PayPal API credentials disconnected." }
  })
}

export async function previewPaypalPayout(
  orgId: string
): Promise<ActionResult<PayoutPreview>> {
  return handleAction("previewPaypalPayout", async () => {
    await getOrgAuth(orgId)
    const preview = await getPayoutPreview(orgId, "paypal")
    return { ok: true, data: preview }
  })
}
