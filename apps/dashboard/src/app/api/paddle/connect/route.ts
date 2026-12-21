import { NextResponse } from "next/server"
import { db } from "@/db/drizzle"
import { organizationPaddleAccount } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { getTeamAuthAction } from "@/lib/server/team/getTeamAuthAction"
import { encrypt } from "@/lib/server/encryption"
import { getPaddleAccount } from "@/lib/server/organization/getPaddleAccount"
import { syncPaddleDiscounts } from "@/lib/server/paddle/syncPaddleDiscounts"
import {
  assertPaddleApiKey,
  createPaddleNotificationSetting,
  deletePaddleNotificationSetting,
} from "@/lib/server/paddle/paddleApi"

export const POST = handleRoute("Paddle Connect", async (req) => {
  const { orgId, apiKey, isTeam } = (await req.json().catch(() => ({}))) as {
    orgId?: string
    apiKey?: string
    isTeam?: boolean
  }

  if (!orgId || !apiKey?.trim()) {
    throw new AppError({
      error: "MISSING_FIELDS",
      toast: "Organization ID and Paddle API key are required",
      status: 400,
    })
  }

  if (isTeam) {
    await getTeamAuthAction(orgId)
  } else {
    await getOrgAuth(orgId)
  }

  const key = apiKey.trim()

  if (await getPaddleAccount(orgId)) {
    throw new AppError({
      error: "ALREADY_CONNECTED",
      toast: "Paddle is already connected. Disconnect it first.",
      status: 409,
    })
  }

  const baseUrl = (
    process.env.PADDLE_WEBHOOK_BASE_URL ||
    process.env.POLAR_WEBHOOK_BASE_URL ||
    process.env.NEXT_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_REDIRECTION_URL
  )?.replace(/\/+$/, "")

  if (!baseUrl) {
    throw new AppError({
      error: "BASE_URL_NOT_CONFIGURED",
      toast:
        "PADDLE_WEBHOOK_BASE_URL or NEXT_PUBLIC_BASE_URL must be configured",
      status: 500,
    })
  }

  // 1. Validate API key + read permissions
  await assertPaddleApiKey(key)

  // 2. Create webhook destination in Paddle (Paddle generates endpoint_secret_key)
  const endpoint = await createPaddleNotificationSetting(
    key,
    `${baseUrl}/api/webhooks/paddle/${orgId}`
  )

  // 3. Persist encrypted credentials; clean up remote destination if DB insert fails
  try {
    await db.insert(organizationPaddleAccount).values({
      orgId,
      webhookEndpointId: endpoint.id,
      encryptedApiKey: encrypt(key),
      encryptedWebhookSecret: encrypt(endpoint.secret),
    })
  } catch (err) {
    await deletePaddleNotificationSetting(key, endpoint.id).catch(() => {})
    throw err
  }

  // 4. Backfill existing discounts (best-effort)
  try {
    await syncPaddleDiscounts(orgId, key)
  } catch (err) {
    console.error("Paddle discount backfill failed:", err)
  }

  return NextResponse.json({
    ok: true,
    toast: "Your Paddle account has been connected.",
  })
})
