"use client"

import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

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
      dotClass: "bg-red-500 ring-red-100",
      badgeClass: "bg-red-50 text-red-700 border-red-200",
      safeScore,
    }
  }
  if (safeScore >= 30) {
    return {
      key: "medium" as const,
      label: "Medium",
      dotClass: "bg-amber-500 ring-amber-100",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      safeScore,
    }
  }
  return {
    key: "low" as const,
    label: "Safe",
    dotClass: "bg-emerald-500 ring-emerald-100",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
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
    <div className={cn("inline-flex flex-col items-start gap-1", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-none whitespace-nowrap shrink-0",
          tier.badgeClass
        )}
      >
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", tier.dotClass)}
        />
        <span>
          {tier.safeScore}/100{showLabel ? ` · ${tier.label}` : ""}
        </span>
      </span>
      {flaggedCount > 0 && (
        <span className="text-[11px] font-medium text-red-600 leading-none whitespace-nowrap pl-1">
          {flaggedCount} flagged
        </span>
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
            className={cn(
              "inline-block h-2 w-2 rounded-full ring-2 shrink-0 cursor-help",
              tier.dotClass
            )}
          />
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs px-2.5 py-1">
          {tooltipText}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
