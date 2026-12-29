import React from "react"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import styles from "@/components/Auth/auth.module.css"

interface PoweredByBrandingProps {
  color?: string
  isLoading: boolean
  showBranding: boolean
}

export const PoweredByBranding = ({
  color,
  isLoading,
  showBranding,
}: PoweredByBrandingProps) => {
  if (!isLoading && !showBranding) return null

  if (isLoading) {
    return (
      <div className={styles.poweredBy}>
        <div className={styles.brandSkeleton}>
          <Skeleton lines={1} label="Loading branding" />
        </div>
      </div>
    )
  }

  const utmLink =
    "https://refearnapp.com?utm_source=affiliate_auth&utm_medium=powered_by&utm_campaign=viral_loop"

  return (
    <div className={styles.poweredBy} style={color ? { color } : undefined}>
      <span>Powered by</span>
      <a
        href={utmLink}
        target="_blank"
        rel="noopener"
        className={styles.poweredByLink}
      >
        <img
          src="/refearnapp.svg"
          alt="RefearnApp"
          className={styles.poweredByLogo}
        />
        RefearnApp
      </a>
    </div>
  )
}
