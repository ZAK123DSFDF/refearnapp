import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db/drizzle"
import { websiteDomain } from "@/db/schema"
import { and, eq, or } from "drizzle-orm"

function getHostname(value?: string | null): string | null {
  if (!value) return null
  try {
    return new URL(value.startsWith("http") ? value : `https://${value}`)
      .hostname.toLowerCase()
      .replace(/\.$/, "")
  } catch {
    return value.split(":")[0].trim().toLowerCase().replace(/\.$/, "")
  }
}

export async function GET(req: NextRequest) {
  const rawDomain = req.nextUrl.searchParams.get("domain")
  const domain = getHostname(rawDomain)

  if (!domain) {
    return NextResponse.json({ allowed: false }, { status: 400 })
  }

  // Always allow the platform's own base domain & optional redirect domain
  const appDomain = getHostname(process.env.NEXT_PUBLIC_APP_DOMAIN)
  const baseHost = getHostname(process.env.NEXT_PUBLIC_BASE_URL)
  const redirectHost = getHostname(process.env.NEXT_PUBLIC_REDIRECTION_URL)

  if (
    (appDomain && domain === appDomain) ||
    (baseHost && domain === baseHost) ||
    (redirectHost && domain === redirectHost)
  ) {
    return NextResponse.json({ allowed: true }, { status: 200 })
  }

  try {
    const [record] = await db
      .select({ id: websiteDomain.id })
      .from(websiteDomain)
      .where(
        and(
          eq(websiteDomain.domainName, domain),
          or(
            eq(websiteDomain.isActive, true),
            eq(websiteDomain.isRedirect, true)
          )
        )
      )
      .limit(1)

    if (!record) {
      return NextResponse.json({ allowed: false }, { status: 404 })
    }

    return NextResponse.json({ allowed: true }, { status: 200 })
  } catch (err) {
    console.error("[check-domain] DB lookup failed:", err)
    return NextResponse.json({ allowed: false }, { status: 500 })
  }
}
