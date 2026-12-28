import { ColumnDef } from "@tanstack/react-table"
import { AffiliateLinkWithStats } from "@/lib/types/affiliate/affiliateLinkWithStats"
import React, { useState } from "react"
import { Button } from "@/components/ui/button"
import { Check, Copy } from "lucide-react"
import { useAtomValue } from "jotai"
import { tableCustomizationAtom } from "@/store/DashboardCustomizationAtom"
import { formatValue } from "@/util/FormatValue"
import { EditableSlugCell } from "@/components/ui-custom/EditableSlugCell"

export const useLinksColumns = (
  affiliate: boolean,
  currency: string,
  orgId: string,
  isPreview?: boolean
): ColumnDef<AffiliateLinkWithStats>[] => {
  const dashboardTable = useAtomValue(tableCustomizationAtom)
  return React.useMemo(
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
            Affiliate Link
          </span>
        ),
        cell: ({ row }) => {
          const url: string = row.getValue("fullUrl")
          const slug: string = row.original.id // "my-slug"
          const slugIndex = url && slug ? url.lastIndexOf(slug) : -1
          const baseUrl = slugIndex >= 0 ? url.slice(0, slugIndex) : ""

          const [isHovered, setIsHovered] = useState(false)
          const [copied, setCopied] = useState(false)

          const handleCopy = () => {
            navigator.clipboard.writeText(url).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1000)
            })
          }

          const iconColor = copied
            ? (affiliate && dashboardTable.tableIconHoverColor) || "#2563eb"
            : isHovered
              ? (affiliate && dashboardTable.tableIconHoverColor) || "#2563eb"
              : (affiliate && dashboardTable.tableIconColor) || ""

          const iconBgColor = copied
            ? "transparent"
            : isHovered
              ? (affiliate && dashboardTable.tableIconHoverBackgroundColor) ||
                "#dbeafe"
              : "transparent"

          return (
            <div
              className="flex items-center"
              style={{
                color:
                  (affiliate && dashboardTable.tableRowSecondaryTextColor) ||
                  undefined,
              }}
            >
              {/* --- Logic Added: Editable Slug instead of static break-all span --- */}
              <div className="flex items-center gap-0">
                <span className="text-muted-foreground/60">{baseUrl}</span>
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
                size="icon"
                variant="ghost"
                onClick={handleCopy}
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                className="ml-5 flex items-center gap-[2px] text-xs rounded-md transition-colors"
                style={{
                  color: iconColor,
                  backgroundColor: iconBgColor,
                }}
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3" style={{ color: iconColor }} />
                    <span style={{ color: iconColor }}>Copied</span>
                  </>
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </Button>
            </div>
          )
        },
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
          <div
            style={{
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("clicks")}
          </div>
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
          <div
            style={{
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("signups")}
          </div>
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
          <div
            style={{
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {row.getValue("sales")}
          </div>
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
            Click to Signup
          </span>
        ),
        cell: ({ row }) => (
          <div
            style={{
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {formatValue("Click to Signup", row.getValue("clickToSignupRate"))}
          </div>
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
            Signup to Paid
          </span>
        ),
        cell: ({ row }) => (
          <div
            style={{
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {formatValue("Signup to Paid", row.getValue("signupToPaidRate"))}
          </div>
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
            <div
              className="font-medium"
              style={{
                color:
                  (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                  undefined,
              }}
            >
              {formatValue("Commission", amount, currency)}
            </div>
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
        cell: ({ row }) => (
          <div
            style={{
              color:
                (affiliate && dashboardTable.tableRowTertiaryTextColor) ||
                undefined,
            }}
          >
            {new Date(row.getValue("createdAt")).toLocaleDateString()}
          </div>
        ),
      },
    ],
    [affiliate, currency, dashboardTable, orgId, isPreview]
  )
}
