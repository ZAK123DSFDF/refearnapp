import React from "react"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import styles from "./ui-chunk1.module.css"

interface SyncNoticeProps {
  className?: string
  intervalText?: string
  shortIntervalText?: string
  dataText?: string
}

export const SyncNotice = ({
  className = "",
  intervalText = "10 minutes",
  shortIntervalText = "10m",
  dataText = "Clicks and signups",
}: SyncNoticeProps) => {
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={`${styles.syncButton} ${className}`.trim()}
          >
            <span className={styles.syncDot} aria-hidden="true" />
            <span>Updates every {shortIntervalText}</span>
          </button>
        </TooltipTrigger>

        <TooltipContent side="bottom" align="start" className={styles.arcTooltip}>
          <p className={styles.tooltipTitle}>Edge data cache</p>
          <p className={styles.tooltipBody}>
            {dataText} sync every {intervalText} to keep tracking fast.
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
