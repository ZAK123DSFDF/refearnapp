import { NextResponse } from "next/server"
import { db } from "@/db/drizzle"
import { organizationPolarAccount } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { encrypt } from "@/lib/server/encryption"
import { getPolarAccount } from "@/lib/server/polar/getPolarAccount"
import { syncPolarDiscounts } from "@/lib/server/polar/syncPolarDiscounts"
import {
  assertPolarToken,
  createPolarWebhookEndpoint,
  deletePolarWebhookEndpoint,
} from "@/lib/server/polar/polarApi"
import { getWebhookBaseUrl } from "@/lib/server/webhooks/getWebhookBaseUrl"

const isUniqueViolation = (err: any) =>
  err?.code === "23505" || err?.cause?.code === "23505"

export const POST = handleRoute("Polar Connect", async (req) => {
  const { orgId, accessToken } = (await req.json().catch(() => ({}))) as {
    orgId?: string
    accessToken?: string
  }

  if (!orgId || !accessToken?.trim()) {
    throw new AppError({
      error: "MISSING_FIELDS",
      toast: "Organization ID and access token are required",
      status: 400,
    })
  }

  // 🔐 Only the org owner can connect
  await getOrgAuth(orgId)

  const token = accessToken.trim()

  if (await getPolarAccount(orgId)) {
    throw new AppError({
      error: "ALREADY_CONNECTED",
      toast: "Polar is already connected. Disconnect it first.",
      status: 409,
    })
  }

  const baseUrl = getWebhookBaseUrl()

  // 1. Validate token + read scopes
  await assertPolarToken(token)

  // 2. Create the webhook endpoint (Polar generates the signing secret)
  const endpoint = await createPolarWebhookEndpoint(
    token,
    `${baseUrl}/api/webhooks/polar/${orgId}`
  )

  // 3. Persist. If this fails, remove the endpoint so we don't leave an orphan.
  try {
    await db.insert(organizationPolarAccount).values({
      orgId,
      polarOrganizationId: endpoint.organizationId,
      webhookEndpointId: endpoint.id,
      encryptedAccessToken: encrypt(token),
      encryptedWebhookSecret: encrypt(endpoint.secret),
    })
  } catch (err) {
    await deletePolarWebhookEndpoint(token, endpoint.id).catch(() => {})
    if (isUniqueViolation(err)) {
      throw new AppError({
        error: "POLAR_ORG_ALREADY_LINKED",
        toast:
          "This Polar organization is already connected to another account",
        status: 409,
      })
    }
    throw err
  }

  // 4. Import discounts that already exist in Polar. Best effort: a failure here
  // must not undo a successful connection (new ones arrive via webhooks).
  try {
    await syncPolarDiscounts(orgId, token)
  } catch (err) {
    console.error("Polar discount backfill failed:", err)
  }

  return NextResponse.json({
    ok: true,
    toast: "Your Polar account has been connected.",
  })
})
