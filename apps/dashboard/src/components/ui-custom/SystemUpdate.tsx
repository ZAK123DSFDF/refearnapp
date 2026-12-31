import React from "react"
import Link from "next/link"
import { Alert } from "@/components/arc/alert/alert"
import { Badge } from "@/components/arc/badge/badge"
import { APP_VERSION } from "@/lib/constants/version"
import styles from "./ui-chunk3.module.css"

interface SystemUpdateProps {
  variant: "banner" | "badge"
  updateInfo?: { isNewer: boolean; latestVersion: string; url: string } | null
}

export const SystemUpdate = ({ variant, updateInfo }: SystemUpdateProps) => {
  const isNewer = updateInfo?.isNewer
  const latestUrl = updateInfo?.url || "#"

  if (variant === "badge") {
    return (
      <Link
        href={latestUrl}
        target={isNewer ? "_blank" : "_self"}
        className={styles.sidebarMetaLink}
      >
        <Badge tone={isNewer ? "info" : "neutral"} size="sm">
          v{APP_VERSION}
        </Badge>
        <span>{isNewer ? "Update ready" : "Up to date"}</span>
      </Link>
    )
  }

  if (variant === "banner" && isNewer) {
    return (
      <div className={styles.updateBanner}>
        <Alert tone="info" title={`Update available: v${updateInfo.latestVersion}`}>
          <div className={styles.updateBannerBody}>
            <span>A newer version is ready to install.</span>
            <Link
              href={latestUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.updateBannerLink}
            >
              View changelog
            </Link>
          </div>
        </Alert>
      </div>
    )
  }

  return null
}
