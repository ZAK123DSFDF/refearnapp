import { NextResponse } from "next/server"
import Stripe from "stripe"
import { organizationStripeAccount } from "@/db/schema"
import { db } from "@/db/drizzle"
import { handleRoute } from "@/lib/handleRoute"
import { getOrgAuth } from "@/lib/server/organization/GetOrgAuth"
import { verifyOAuthState } from "@/lib/server/oauthState"

export const GET = handleRoute("Stripe OAuth Callback", async (request) => {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: "2025-08-27.basil",
  })
  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const rawState = searchParams.get("state")
  const orgId = verifyOAuthState(rawState)
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL
  if (!code || !orgId) {
    console.warn("Stripe callback rejected:", {
      hasCode: Boolean(code),
      stateLooksSigned: Boolean(rawState && rawState.split(".").length >= 3),
    })
    const message = !code
      ? "Missing authorization code"
      : "Connection link is invalid or expired. Please start again."
    return NextResponse.redirect(
      `${baseUrl}/organization/unknown/stripeErrorPage?message=${encodeURIComponent(message)}`
    )
  }
  // 🔐 The logged-in user must still be an admin of that org
  await getOrgAuth(orgId)

  const response = await stripe.oauth.token({
    grant_type: "authorization_code",
    code,
  })
  const connectedAccountId = response.stripe_user_id
  if (!connectedAccountId) {
    throw new Error("Stripe did not return a user ID")
  }

  const account = await stripe.accounts.retrieve(connectedAccountId)
  await db
    .insert(organizationStripeAccount)
    .values({
      stripeAccountId: connectedAccountId,
      orgId: orgId,
      email: account.email ?? null,
    })
    .onConflictDoUpdate({
      target: [
        organizationStripeAccount.stripeAccountId,
        organizationStripeAccount.orgId,
      ],
      set: {
        email: account.email ?? null,
        updatedAt: new Date(),
      },
    })

  return NextResponse.redirect(
    `${baseUrl}/organization/${orgId}/stripeSuccessPage?account=${connectedAccountId}`
  )
})
