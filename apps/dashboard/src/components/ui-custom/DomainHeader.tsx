"use client"

import React from "react"
import styles from "./ui-chunk3.module.css"

export function DomainHeader({
  domain,
  route,
  className,
}: {
  domain?: string
  route: string
  className?: string
}) {
  if (!domain) return null
  const noSlashRoutes = ["/", "/splash-loading", "/splash-error"]
  const normalized = route.startsWith("/") ? route : `/${route}`
  const mapped =
    normalized === "/dashboard" ? "/dashboard/analytics" : normalized
  const cleanRoute = noSlashRoutes.includes(mapped) ? "" : mapped
  const fullUrl = `https://${domain}${cleanRoute}`

  return (
    <a
      href={fullUrl}
      target="_blank"
      rel="noopener noreferrer"
      title="Open preview in new tab"
      className={[styles.domainBar, className].filter(Boolean).join(" ")}
    >
      {fullUrl}
    </a>
  )
}
