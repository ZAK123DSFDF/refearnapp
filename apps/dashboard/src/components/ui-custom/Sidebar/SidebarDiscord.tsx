"use client"

import React from "react"
import { RefreshCw } from "lucide-react"
import { DiscordIcon } from "@/components/ui-custom/DiscordIcon"
import { useDiscordSync } from "@/hooks/useDiscordSync"
import styles from "../ui-chunk3.module.css"

interface SidebarDiscordProps {
  orgId: string
  isPremium: boolean
  isUltimate: boolean
}

export const SidebarDiscord = ({
  orgId,
  isPremium,
  isUltimate,
}: SidebarDiscordProps) => {
  const { sync, isPending } = useDiscordSync(orgId)

  const label = isUltimate
    ? "Ultimate Discord"
    : isPremium
      ? "Pro Discord"
      : "Community Discord"

  const handleAction = () => {
    if (isPremium) {
      sync()
    } else {
      window.open("https://discord.gg/fHw9j7P3w9", "_blank", "noopener,noreferrer")
    }
  }

  return (
    <button
      type="button"
      onClick={handleAction}
      disabled={isPending}
      className={styles.sidebarActionCard}
    >
      <span className={styles.sidebarActionLeft}>
        {isPending ? (
          <RefreshCw
            size={15}
            strokeWidth={1.75}
            style={{ color: "var(--text-muted)", flex: "none" }}
            aria-hidden="true"
          />
        ) : (
          <DiscordIcon className="h-4 w-4 shrink-0" />
        )}
        <span className={styles.sidebarActionLabel}>
          {isPending ? "Syncing roles" : label}
        </span>
      </span>
    </button>
  )
}
