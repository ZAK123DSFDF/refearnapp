import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationPolarAccount } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { decrypt } from "@/lib/server/encryption"
import { getPolarAccount } from "@/lib/server/polar/getPolarAccount"
import { deletePolarWebhookEndpoint } from "@/lib/server/polar/polarApi"

export const POST = handleRoute("Polar Disconnect", async (req) => {
  const { orgId } = (await req.json().catch(() => ({}))) as { orgId?: string }

  if (!orgId) {
    throw new AppError({
      error: "MISSING_ORG_ID",
      toast: "Organization ID is required",
      status: 400,
    })
  }

  await getOrgAuth(orgId)

  const account = await getPolarAccount(orgId)
  if (!account) {
    throw new AppError({
      error: "NOT_FOUND",
      toast: "No Polar account connected for this organization",
      status: 404,
    })
  }

  // 1. Try to remove the webhook endpoint from Polar
  let remoteRemoved = false
  try {
    const token = decrypt(account.encryptedAccessToken)
    const status = await deletePolarWebhookEndpoint(
      token,
      account.webhookEndpointId
    )

    if (status === 404 || (status >= 200 && status < 300)) {
      remoteRemoved = true // removed, or the user already deleted it
    } else if (status !== 401 && status !== 403) {
      // Polar-side/transient error: keep our record so the user can retry
      throw new AppError({
        error: "POLAR_DELETE_FAILED",
        toast: "Could not remove the webhook from Polar. Please try again.",
        status: 502,
      })
    }
    // 401/403 = token revoked or expired -> we cannot remove it remotely
  } catch (err) {
    if (err instanceof AppError) throw err
    // decrypt failure: fall through and just remove our record
  }

  // 2. Remove our record (this also deletes the stored token and secret)
  await db
    .delete(organizationPolarAccount)
    .where(eq(organizationPolarAccount.orgId, orgId))

  return NextResponse.json({
    ok: true,
    toast: remoteRemoved
      ? "Polar disconnected and the webhook was removed."
      : "Polar disconnected. We couldn't remove the webhook because the token is no longer valid; delete it manually in Polar under Settings → Webhooks.",
  })
})
