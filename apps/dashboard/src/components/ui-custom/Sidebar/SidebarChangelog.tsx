"use client"

import React, { useEffect, useState } from "react"
import { ExternalLink, Sparkles } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import styles from "../ui-chunk3.module.css"

const rawVersion = process.env.NEXT_PUBLIC_APP_VERSION || "0.0.0"
export const LATEST_CHANGELOG_VERSION = rawVersion.startsWith("v")
  ? rawVersion
  : `v${rawVersion}`
const STORAGE_KEY = "refearnapp_last_seen_changelog"
const CHANGELOG_URL = "https://refearnapp.com/changelog"

export function SidebarChangelog() {
  const [hasUnread, setHasUnread] = useState(false)

  useEffect(() => {
    try {
      const lastSeen = window.localStorage.getItem(STORAGE_KEY)
      setHasUnread(lastSeen !== LATEST_CHANGELOG_VERSION)
    } catch {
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
      className={styles.sidebarActionCard}
    >
      <span className={styles.sidebarActionLeft}>
        <Sparkles
          size={14}
          strokeWidth={1.75}
          style={{ color: "var(--text-secondary)", flex: "none" }}
          aria-hidden="true"
        />
        <span className={styles.sidebarActionLabel}>What&apos;s new</span>
      </span>

      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "none" }}>
        {hasUnread ? (
          <Badge tone="info" size="sm">
            New
          </Badge>
        ) : (
          <span
            style={{
              fontSize: "var(--text-xs)",
              color: "var(--text-muted)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {LATEST_CHANGELOG_VERSION}
          </span>
        )}
        <ExternalLink
          size={12}
          strokeWidth={1.75}
          style={{ color: "var(--text-muted)" }}
          aria-hidden="true"
        />
      </span>
    </a>
  )
}
