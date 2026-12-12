import { NextResponse } from "next/server"
import { eq } from "drizzle-orm"
import { db } from "@/db/drizzle"
import { organizationPolarAccount } from "@/db/schema"
import { handleRoute } from "@/lib/handleRoute"
import { AppError } from "@/lib/exceptions"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { decrypt } from "@/lib/server/encryption"
import { getPolarAccount } from "@/lib/server/polar/getPolarAccount"
import { polarFetch } from "@/lib/server/polar/polarApi"

export const POST = handleRoute("Get Polar Status", async (req) => {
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
    return NextResponse.json({ ok: true, connected: false })
  }

  // Unknown = we could not verify right now (don't treat as disconnected).
  const unknown = {
    ok: true,
    connected: true,
    tokenValid: null,
    webhookEnabled: null,
  }

  let token: string
  try {
    token = decrypt(account.encryptedAccessToken)
  } catch {
    return NextResponse.json({ ...unknown, tokenValid: false })
  }

  try {
    const res = await polarFetch(
      token,
      `/v1/webhooks/endpoints/${account.webhookEndpointId}`
    )

    // The user deleted the endpoint inside Polar -> treat as disconnected.
    if (res.status === 404) {
      await db
        .delete(organizationPolarAccount)
        .where(eq(organizationPolarAccount.orgId, orgId))
      return NextResponse.json({ ok: true, connected: false })
    }

    if (res.status === 401 || res.status === 403) {
      return NextResponse.json({ ...unknown, tokenValid: false })
    }

    if (!res.ok) return NextResponse.json(unknown)

    return NextResponse.json({
      ok: true,
      connected: true,
      tokenValid: true,
      // Polar auto-disables an endpoint after 10 consecutive failed deliveries
      webhookEnabled: res.data?.enabled !== false,
    })
  } catch {
    return NextResponse.json(unknown)
  }
})
