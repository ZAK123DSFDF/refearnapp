"use client"

import { Link2Off } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import styles from "./AffiliateDialogs.module.css"

interface CurrentAffiliateCardProps {
  affiliate?: {
    name?: string
    email?: string
  }
  onUnlink?: () => void
  isPending?: boolean
}

export function CurrentAffiliateCard({
  affiliate,
  onUnlink,
  isPending,
}: CurrentAffiliateCardProps) {
  const isAssigned = !!affiliate?.name

  return (
    <div className={styles.current}>
      <span className={styles.avatar} aria-hidden="true">
        {affiliate?.name?.charAt(0).toUpperCase() ?? "?"}
      </span>
      <div className={styles.who}>
        <p className={styles.caption}>Currently assigned to</p>
        <p className={styles.name}>{affiliate?.name || "No affiliate linked"}</p>
        <p className={styles.email}>
          {affiliate?.email || "Connect an affiliate to track conversions"}
        </p>
      </div>
      {isAssigned && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className={styles.unlink}
          loading={isPending}
          onClick={onUnlink}
        >
          <Link2Off size={14} aria-hidden="true" />
          Unlink
        </Button>
      )}
    </div>
  )
}
