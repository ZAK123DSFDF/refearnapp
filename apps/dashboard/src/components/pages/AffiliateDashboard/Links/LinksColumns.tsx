"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { useAtomValue } from "jotai"
import { Check, Copy } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { AffiliateLinkWithStats } from "@/lib/types/affiliate/affiliateLinkWithStats"
import { tableCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { formatValue } from "@/util/FormatValue"
import { EditableSlugCell } from "@/components/ui-custom/EditableSlugCell"
import { useCustomToast } from "@/components/ui-custom/ShowCustomToast"

const createdDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

function LinkUrlCell({
  url,
  slug,
  affiliate,
  orgId,
  isPreview,
}: {
  url: string
  slug: string
  affiliate: boolean
  orgId: string
  isPreview?: boolean
}) {
  const dashboardTable = useAtomValue(tableCustomizationAtom)
  const [isHovered, setIsHovered] = useState(false)
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { showCustomToast } = useCustomToast()

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const slugIndex = url && slug ? url.lastIndexOf(slug) : -1
  const baseUrl = slugIndex >= 0 ? url.slice(0, slugIndex) : ""

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      showCustomToast({
        type: "success",
        title: "Copied",
        description: "Affiliate link copied to clipboard.",
        affiliate,
      })
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setCopied(false), 1400)
    } catch {
      setCopied(false)
      showCustomToast({
        type: "error",
        title: "Copy failed",
        description: "Select the link and copy it manually.",
        affiliate,
      })
    }
  }

  const iconColor =
    copied || isHovered
      ? (affiliate && dashboardTable.tableIconHoverColor) || undefined
      : (affiliate && dashboardTable.tableIconColor) || undefined
  const iconBg =
    !copied && isHovered
      ? (affiliate && dashboardTable.tableIconHoverBackgroundColor) || undefined
      : undefined

  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 8,
        minWidth: 0,
        color:
          (affiliate && dashboardTable.tableRowSecondaryTextColor) || undefined,
      }}
    >
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          minWidth: 0,
        }}
      >
        <span style={{ color: "var(--text-muted)" }}>{baseUrl}</span>
        <EditableSlugCell
          linkId={slug}
          initialSlug={slug}
          affiliate={affiliate}
          orgId={orgId}
          isPreview={isPreview}
        />
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        iconOnly
        aria-label={copied ? `Copied ${url}` : `Copy link ${url}`}
        onClick={handleCopy}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        style={
          iconColor || iconBg
            ? { color: iconColor, backgroundColor: iconBg }
            : undefined
        }
      >
        {copied ? (
          <Check size={14} strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Copy size={14} strokeWidth={1.75} aria-hidden="true" />
        )}
      </Button>
    </div>
  )
}

export const useLinksColumns = (
  affiliate: boolean,
  currency: string,
  orgId: string,
  isPreview?: boolean
): ColumnDef<AffiliateLinkWithStats>[] => {
  const dashboardTable = useAtomValue(tableCustomizationAtom)

  return useMemo(
    () => [
      {
        accessorKey: "fullUrl",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Affiliate link
          </span>
        ),
        cell: ({ row }) => (
          <LinkUrlCell
            url={row.getValue("fullUrl")}
            slug={row.original.id}
            affiliate={affiliate}
            orgId={orgId}
            isPreview={isPreview}
          />
        ),
      },
      {
        accessorKey: "clicks",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Clicks
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("clicks")}
          </span>
        ),
      },
      {
        accessorKey: "signups",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Signups
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("signups")}
          </span>
        ),
      },
      {
        accessorKey: "sales",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Sales
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("sales")}
          </span>
        ),
      },
      {
        accessorKey: "clickToSignupRate",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Click to signup
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {formatValue("Click to Signup", row.getValue("clickToSignupRate"))}
          </span>
        ),
      },
      {
        accessorKey: "signupToPaidRate",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Signup to paid
          </span>
        ),
        cell: ({ row }) => (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {formatValue("Signup to Paid", row.getValue("signupToPaidRate"))}
          </span>
        ),
      },
      {
        accessorKey: "commission",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Commission
          </span>
        ),
        cell: ({ row }) => {
          const amount = row.getValue("commission") as number
          return (
            <span
              style={{
                fontWeight: 500,
                fontVariantNumeric: "tabular-nums",
                color:
                  (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                  undefined,
              }}
            >
              {formatValue("Commission", amount, currency)}
            </span>
          )
        },
      },
      {
        accessorKey: "createdAt",
        header: () => (
          <span
            style={{
              color:
                (affiliate && dashboardTable.tableHeaderTextColor) || undefined,
            }}
          >
            Created
          </span>
        ),
        cell: ({ row }) => {
          const raw = row.getValue("createdAt")
          const date = new Date(String(raw))
          const label = Number.isNaN(date.getTime())
            ? String(raw ?? "")
            : createdDateFormatter.format(date)
          return (
            <span
              style={{
                fontVariantNumeric: "tabular-nums",
                color:
                  (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                  undefined,
              }}
            >
              {label}
            </span>
          )
        },
      },
    ],
    [affiliate, currency, dashboardTable, orgId, isPreview]
  )
}
