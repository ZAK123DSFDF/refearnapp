"use client"

import React, { useEffect, useState } from "react"
import { Sparkles, ExternalLink } from "lucide-react"

// Bump this whenever you add a new entry to apps/landing-page/src/data/changelog.ts
const rawVersion = process.env.NEXT_PUBLIC_APP_VERSION || "0.0.0"
export const LATEST_CHANGELOG_VERSION = rawVersion.startsWith("v")
  ? rawVersion
  : `v${rawVersion}`
const STORAGE_KEY = "refearnapp_last_seen_changelog"
const CHANGELOG_URL = "https://refearnapp.com/changelog"

export function SidebarChangelog() {
  // Start false to avoid SSR/client hydration mismatch
  const [hasUnread, setHasUnread] = useState(false)

  useEffect(() => {
    try {
      const lastSeen = window.localStorage.getItem(STORAGE_KEY)
      setHasUnread(lastSeen !== LATEST_CHANGELOG_VERSION)
    } catch {
      // Ignore storage errors (private browsing / blocked storage)
      setHasUnread(false)
    }
  }, [])

  const handleClick = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, LATEST_CHANGELOG_VERSION)
    } catch {
      // Ignore storage errors
    }
    setHasUnread(false)
  }

  return (
    <a
      href={CHANGELOG_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className="flex w-full items-center justify-between gap-2 rounded-md border border-border/60 bg-background px-3 py-2 text-xs font-medium text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="relative flex h-4 w-4 shrink-0 items-center justify-center">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          {hasUnread && (
            <span
              className="absolute -top-0.5 -right-0.5 flex h-2 w-2"
              aria-hidden="true"
            >
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-indigo-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-indigo-600" />
            </span>
          )}
        </span>
        <span className="truncate">What&apos;s New</span>
      </span>

      <span className="flex items-center gap-1.5 shrink-0">
        {hasUnread ? (
          <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-indigo-700">
            New
          </span>
        ) : (
          <span className="font-mono text-[10px] text-muted-foreground">
            {LATEST_CHANGELOG_VERSION}
          </span>
        )}
        <ExternalLink className="h-3 w-3 text-muted-foreground" />
      </span>
    </a>
  )
}
