"use client"

import { Badge } from "@/components/arc/badge/badge"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import styles from "./ui-chunk1.module.css"

interface RiskScoreBadgeProps {
  score: number
  flaggedCount?: number
  showLabel?: boolean
  className?: string
}

export function getRiskTier(score: number, flaggedCount: number = 0) {
  const safeScore = Math.max(0, Math.min(100, Math.round(score || 0)))
  if (flaggedCount > 0 || safeScore >= 70) {
    return {
      key: "high" as const,
      label: "High",
      tone: "danger" as const,
      dotClass: styles.riskDotHigh,
      safeScore,
    }
  }
  if (safeScore >= 30) {
    return {
      key: "medium" as const,
      label: "Medium",
      tone: "warning" as const,
      dotClass: styles.riskDotMedium,
      safeScore,
    }
  }
  return {
    key: "low" as const,
    label: "Safe",
    tone: "success" as const,
    dotClass: styles.riskDotLow,
    safeScore,
  }
}

export function RiskScoreBadge({
  score,
  flaggedCount = 0,
  showLabel = true,
  className,
}: RiskScoreBadgeProps) {
  const tier = getRiskTier(score, flaggedCount)

  return (
    <div className={[styles.riskStack, className].filter(Boolean).join(" ")}>
      <Badge tone={tier.tone} size="sm" dot>
        {tier.safeScore}/100{showLabel ? ` · ${tier.label}` : ""}
      </Badge>
      {flaggedCount > 0 && (
        <span className={styles.riskFlaggedNote}>{flaggedCount} flagged</span>
      )}
    </div>
  )
}

interface RiskStatusDotProps {
  score?: number
  flaggedCount?: number
  heldUnpaid?: number
}

export function RiskStatusDot({
  score = 0,
  flaggedCount = 0,
  heldUnpaid = 0,
}: RiskStatusDotProps) {
  const tier = getRiskTier(score, flaggedCount)

  const tooltipText =
    tier.key === "high"
      ? flaggedCount > 0
        ? `Flagged (${flaggedCount}) · Risk ${tier.safeScore}/100`
        : `High risk · ${tier.safeScore}/100`
      : tier.key === "medium"
        ? `Needs review · Risk ${tier.safeScore}/100`
        : heldUnpaid > 0
          ? `Safe · Risk ${tier.safeScore}/100 (funds on hold)`
          : `Safe · Risk ${tier.safeScore}/100`

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            aria-label={tooltipText}
            className={`${styles.riskDot} ${tier.dotClass}`}
          />
        </TooltipTrigger>
        <TooltipContent side="top" className={styles.arcTooltip}>
          {tooltipText}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
