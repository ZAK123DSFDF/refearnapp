import { NextRequest, NextResponse } from "next/server"
import { db } from "@/db/drizzle"
import { affiliateLink, organization, websiteDomain } from "@/db/schema"
import { and, eq } from "drizzle-orm"
import { isReservedDomain } from "@/lib/constants/domains"
import {
  buildRedirectTargetUrl,
  normalizeBrandedLinkPrefix,
  RESERVED_BRANDED_LINK_PREFIXES,
} from "@/lib/constants/brandedLinks"

function normalizeHost(rawHost: string): string {
  return rawHost
    .split(",")[0]
    .trim()
    .split(":")[0]
    .toLowerCase()
    .replace(/\.$/, "")
}

function parseBrandedLinkPath(
  pathname: string
): { prefix: string; slug: string } | null {
  const match = pathname.match(/^\/([^/]+)\/([^/]+)\/?$/)
  if (!match) return null

  try {
    const prefix = normalizeBrandedLinkPrefix(decodeURIComponent(match[1]))
    // Keep exact slug case because generated nanoid codes are mixed-case
    const slug = decodeURIComponent(match[2]).trim()
    if (!prefix || !slug) return null
    return { prefix, slug }
  } catch {
    return null
  }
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

  // Find domain + org branded-link settings in a single query
  const [domain] = await db
    .select({
      orgId: websiteDomain.orgId,
      isActive: websiteDomain.isActive,
      isRedirect: websiteDomain.isRedirect,
      isPrimary: websiteDomain.isPrimary,
      websiteUrl: organization.websiteUrl,
      referralParam: organization.referralParam,
      brandedLinksEnabled: organization.brandedLinksEnabled,
      brandedLinkPrefix: organization.brandedLinkPrefix,
      brandedLinkPreviousPrefixes: organization.brandedLinkPreviousPrefixes,
    })
    .from(websiteDomain)
    .innerJoin(organization, eq(organization.id, websiteDomain.orgId))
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

  // Branded referral link redirect: orgdomain.com/{prefix}/{slug} -> https://{websiteUrl}?{ref}={slug}
  const parsed = parseBrandedLinkPath(req.nextUrl.pathname)
  if (parsed && !RESERVED_BRANDED_LINK_PREFIXES.has(parsed.prefix)) {
    const activePrefix = normalizeBrandedLinkPrefix(domain.brandedLinkPrefix)
    const previousPrefixes = (domain.brandedLinkPreviousPrefixes ?? []).map(
      normalizeBrandedLinkPrefix
    )
    const matchesActive =
      domain.brandedLinksEnabled && parsed.prefix === activePrefix
    const matchesPrevious = previousPrefixes.includes(parsed.prefix)

    if (matchesActive || matchesPrevious) {
      const [link] = await db
        .select({ id: affiliateLink.id })
        .from(affiliateLink)
        .where(
          and(
            eq(affiliateLink.id, parsed.slug),
            eq(affiliateLink.organizationId, domain.orgId)
          )
        )
        .limit(1)

      if (!link) {
        return NextResponse.rewrite(new URL("/404", req.url))
      }

      const targetUrl = buildRedirectTargetUrl({
        websiteUrl: domain.websiteUrl,
        referralParam: domain.referralParam,
        code: link.id,
        incomingSearchParams: req.nextUrl.searchParams,
      })

      const redirectResponse = NextResponse.redirect(targetUrl, 302)
      redirectResponse.headers.set("Cache-Control", "no-store")
      return redirectResponse
    }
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
