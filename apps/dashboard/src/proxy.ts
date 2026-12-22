import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db/drizzle"
import { websiteDomain } from "@/db/schema"
import { and, eq } from "drizzle-orm"
import { isReservedDomain } from "@/lib/constants/domains"

function normalizeHost(rawHost: string): string {
  return rawHost
    .split(",")[0]
    .trim()
    .split(":")[0]
    .toLowerCase()
    .replace(/\.$/, "")
}

export async function proxy(req: NextRequest) {
  const rawHost = req.headers.get("x-forwarded-host") || req.headers.get("host")
  if (!rawHost) return NextResponse.next()

  const host = normalizeHost(rawHost)

  // Skip platform / dev / vercel (note: tenant.localhost is NOT skipped)
  if (
    isReservedDomain(host) ||
    host.endsWith(".vercel.app") ||
    host === "localhost" ||
    host === "127.0.0.1"
  ) {
    return NextResponse.next()
  }

  // Find domain
  const [domain] = await db
    .select({
      orgId: websiteDomain.orgId,
      isActive: websiteDomain.isActive,
      isRedirect: websiteDomain.isRedirect,
      isPrimary: websiteDomain.isPrimary,
    })
    .from(websiteDomain)
    .where(eq(websiteDomain.domainName, host))
    .limit(1)

  if (!domain) {
    return NextResponse.rewrite(new URL("/404", req.url))
  }

  // Redirect case
  if (domain.isRedirect && !domain.isPrimary) {
    const [primary] = await db
      .select({ domainName: websiteDomain.domainName })
      .from(websiteDomain)
      .where(
        and(
          eq(websiteDomain.orgId, domain.orgId),
          eq(websiteDomain.isPrimary, true)
        )
      )
      .limit(1)

    if (!primary) {
      return NextResponse.rewrite(new URL("/404", req.url))
    }

    const proto =
      req.headers.get("x-forwarded-proto")?.split(",")[0].trim() || "https"

    return NextResponse.redirect(
      new URL(
        req.nextUrl.pathname + req.nextUrl.search,
        `${proto}://${primary.domainName}`
      ),
      308
    )
  }

  if (!domain.isActive) {
    return NextResponse.rewrite(new URL("/404", req.url))
  }

  if (req.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/login", req.url), 307)
  }

  const rewriteUrl = new URL(
    `/affiliate/${domain.orgId}${req.nextUrl.pathname}${req.nextUrl.search}`,
    req.url
  )

  const response = NextResponse.rewrite(rewriteUrl)
  response.headers.set("x-current-host", host)

  return response
}

export const config = {
  matcher: ["/((?!_next|api|.*\\..*).*)"],
}
