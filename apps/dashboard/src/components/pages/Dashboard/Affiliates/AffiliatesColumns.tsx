"use client"

import { ColumnDef } from "@tanstack/react-table"
import { CheckCircle, Clock, ShieldAlert, UserX } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { AffiliateStats } from "@/lib/types/affiliate/affiliateStats"
import { getCommonAffiliateColumns } from "@/components/ui-custom/CommonColumns"
import { AffiliateStatus } from "@/db/schema"
import { TableActionPopover } from "@/components/ui-custom/TableActionPopover"
import styles from "@/components/ui-custom/ui-chunk1.module.css"

export type AffiliateTableView = "performance" | "fraud"

export const AffiliatesColumns = (
  onEmailClick?: (id: string) => void,
  onStatusChange?: (id: string, status: AffiliateStatus) => void,
  currentStatus: AffiliateStatus = "active",
  onAnalyzeClick?: (id: string) => void,
  viewMode: AffiliateTableView = "performance"
): ColumnDef<AffiliateStats>[] => {
  const commonAffiliate = getCommonAffiliateColumns(
    onEmailClick,
    onAnalyzeClick
  )

  const actionsColumn: ColumnDef<AffiliateStats> = {
    id: "actions",
    header: "Actions",
    cell: ({ row }) => (
      <TableActionPopover label={`Actions for ${row.original.email}`}>
        <p className={styles.menuSectionLabel}>Review</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={styles.menuItem}
          onClick={() => onAnalyzeClick?.(row.original.id)}
        >
          <ShieldAlert size={14} strokeWidth={1.75} aria-hidden="true" />
          Fraud analysis
        </Button>

        <div className={styles.menuDivider} />
        <p className={styles.menuSectionLabel}>Move to</p>

        {currentStatus === "active" && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={`${styles.menuItem} ${styles.menuItemWarn}`}
              onClick={() => onStatusChange?.(row.original.id, "suspended")}
            >
              <ShieldAlert size={14} strokeWidth={1.75} aria-hidden="true" />
              Suspend
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={`${styles.menuItem} ${styles.menuItemDanger}`}
              onClick={() => onStatusChange?.(row.original.id, "rejected")}
            >
              <UserX size={14} strokeWidth={1.75} aria-hidden="true" />
              Reject
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={styles.menuItem}
              onClick={() => onStatusChange?.(row.original.id, "pending")}
            >
              <Clock size={14} strokeWidth={1.75} aria-hidden="true" />
              Move to pending
            </Button>
          </>
        )}

        {currentStatus === "pending" && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={`${styles.menuItem} ${styles.menuItemSuccess}`}
              onClick={() => onStatusChange?.(row.original.id, "active")}
            >
              <CheckCircle size={14} strokeWidth={1.75} aria-hidden="true" />
              Approve and activate
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={`${styles.menuItem} ${styles.menuItemDanger}`}
              onClick={() => onStatusChange?.(row.original.id, "rejected")}
            >
              <UserX size={14} strokeWidth={1.75} aria-hidden="true" />
              Reject application
            </Button>
          </>
        )}

        {currentStatus === "suspended" && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={`${styles.menuItem} ${styles.menuItemSuccess}`}
            onClick={() => onStatusChange?.(row.original.id, "active")}
          >
            <CheckCircle size={14} strokeWidth={1.75} aria-hidden="true" />
            Reactivate
          </Button>
        )}

        {currentStatus === "rejected" && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={`${styles.menuItem} ${styles.menuItemSuccess}`}
            onClick={() => onStatusChange?.(row.original.id, "active")}
          >
            <CheckCircle size={14} strokeWidth={1.75} aria-hidden="true" />
            Restore and activate
          </Button>
        )}
      </TableActionPopover>
    ),
  }

  if (viewMode === "fraud") {
    return [
      commonAffiliate.email,
      commonAffiliate.sales,
      commonAffiliate.commission,
      commonAffiliate.unpaid,
      commonAffiliate.riskScore,
      {
        id: "avgSuspicionScore",
        header: "Avg score",
        cell: ({ row }) => (
          <span
            style={{
              fontSize: "var(--text-sm)",
              color: "var(--text-secondary)",
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {row.original.avgSuspicionScore ?? 0}/100
          </span>
        ),
      },
      commonAffiliate.analysis,
      actionsColumn,
    ]
  }

  return [
    commonAffiliate.email,
    commonAffiliate.links,
    commonAffiliate.visitors,
    commonAffiliate.sales,
    {
      accessorKey: "signups",
      header: "Signups",
      cell: ({ row }) => (
        <span style={{ fontVariantNumeric: "tabular-nums" }}>
          {row.original.signups ?? 0}
        </span>
      ),
    },
    {
      accessorKey: "clickToSignupRate",
      header: "Click to signup",
      cell: ({ row }) => {
        const rate = parseFloat(row.getValue("clickToSignupRate"))
        return (
          <span style={{ fontVariantNumeric: "tabular-nums" }}>
            {isNaN(rate) ? "0.00%" : `${rate.toFixed(2)}%`}
          </span>
        )
      },
    },
    {
      accessorKey: "signupToPaidRate",
      header: "Signup to paid",
      cell: ({ row }) => {
        const rate = parseFloat(row.getValue("signupToPaidRate"))
        return (
          <span style={{ fontVariantNumeric: "tabular-nums" }}>
            {isNaN(rate) ? "0.00%" : `${rate.toFixed(2)}%`}
          </span>
        )
      },
    },
    commonAffiliate.commission,
    commonAffiliate.paid,
    commonAffiliate.unpaid,
    actionsColumn,
  ]
}
