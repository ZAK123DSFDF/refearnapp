"use client"

import { useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import z from "zod"
import { Mail, Plus, ShieldAlert } from "lucide-react"
import { AffiliateDateRangeControl } from "@/components/ui-custom/AffiliateDateRangeControl"
import { TableTop } from "@/components/ui-custom/TableTop"
import {
  AffiliatesColumns,
  AffiliateTableView,
} from "@/components/pages/Dashboard/Affiliates/AffiliatesColumns"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import PaginationControls from "@/components/ui-custom/PaginationControls"
import { useAppQuery } from "@/hooks/useAppQuery"
import { TableView } from "@/components/ui-custom/TableView"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { api } from "@/lib/apiClient"
import { Form } from "@/components/ui/form"
import { useAppTable } from "@/hooks/useAppTable"
import { OrderBy } from "@/lib/types/analytics/orderTypes"
import {
  inviteTeamAffiliateAction,
  updateTeamAffiliateStatusAction,
} from "@/app/(organization)/organization/[orgId]/teams/dashboard/affiliates/action"
import {
  inviteAffiliateAction,
  updateAffiliateStatusAction,
} from "@/app/(organization)/organization/[orgId]/dashboard/affiliates/action"
import { useAppMutation } from "@/hooks/useAppMutation"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { InputField, TextareaField } from "@/components/Auth/FormFields"
import { AffiliateUpdateDialog } from "@/components/ui-custom/AffiliateUpdateDialog"
import { AffiliateDetails } from "./AffiliateDetails"
import { AffiliateAnalysisDialog } from "./AffiliateAnalysisDialog"
import { AffiliateStatus } from "@/db/schema"
import { SyncNotice } from "@/components/ui-custom/SyncNotice"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"
import MonthSelect from "@/components/ui-custom/MonthSelect"

interface AffiliatesTableProps {
  orgId: string
  cardTitle?: string
  showHeader?: boolean
  affiliate: boolean
  mode?: "default" | "top"
  isTeam?: boolean
  orderOptions?: OrderBy[]
}

const inviteSchema = z.object({
  email: z.string().email("Enter an email like name@company.com"),
  message: z.string().min(1, "Enter a message"),
})

export default function AffiliatesTable({
  orgId,
  cardTitle = "All affiliates",
  showHeader = false,
  affiliate = false,
  mode = "default",
  isTeam = false,
  orderOptions,
}: AffiliatesTableProps) {
  const [openInvite, setOpenInvite] = useState(false)
  const [openUpdate, setOpenUpdate] = useState(false)
  const [selectedAffiliateId, setSelectedAffiliateId] = useState<string | null>(
    null
  )
  const [viewMode, setViewMode] = useState<AffiliateTableView>("performance")
  const [analysisAffiliateId, setAnalysisAffiliateId] = useState<string | null>(
    null
  )
  const excludeFlagged = mode === "top"
  const [status, setStatus] = useState<AffiliateStatus>("active")
  const queryClient = useQueryClient()

  const inviteAction = isTeam
    ? inviteTeamAffiliateAction
    : inviteAffiliateAction
  useVerifyTeamSession(orgId, isTeam)

  const form = useForm<z.infer<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", message: "" },
  })

  const inviteMutation = useAppMutation(inviteAction, {
    onSuccess: (res) => {
      if (res.ok) {
        setOpenInvite(false)
        form.reset()
      }
    },
  })

  const onInviteSubmit = (data: z.infer<typeof inviteSchema>) => {
    inviteMutation.mutate({ ...data, orgId })
  }

  const { data: affiliateDetail, isPending: detailPending } = useAppQuery(
    ["affiliate-detail", orgId, selectedAffiliateId, isTeam],
    (oid, aid) =>
      isTeam
        ? api.organization.teams.dashboard.affiliateDetail([oid, aid!])
        : api.organization.dashboard.affiliateDetail([oid, aid!]),
    [orgId, selectedAffiliateId] as const,
    { enabled: !!selectedAffiliateId }
  )

  const statusMutation = useAppMutation(
    isTeam ? updateTeamAffiliateStatusAction : updateAffiliateStatusAction,
    {
      affiliate: false,
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [isTeam ? "team-affiliates" : "org-affiliates", orgId],
        })
      },
    }
  )

  const columns = useMemo(
    () =>
      AffiliatesColumns(
        (id) => setSelectedAffiliateId(id),
        (id, newStatus) => {
          statusMutation.mutate({ orgId, affiliateId: id, status: newStatus })
        },
        status,
        (id) => setAnalysisAffiliateId(id),
        mode === "top" ? "performance" : viewMode
      ),
    [orgId, status, statusMutation, mode, viewMode]
  )

  const { filters, setFilters } = useQueryFilter()
  const {
    data: searchData,
    error: searchError,
    isPending: searchPending,
  } = useAppQuery(
    [
      isTeam ? "team-affiliates" : "org-affiliates",
      orgId,
      status,
      excludeFlagged,
      filters.year,
      filters.month,
      filters.orderBy,
      filters.orderDir,
      filters.offset,
      filters.email,
    ],
    (id, query) =>
      isTeam
        ? api.organization.teams.dashboard.affiliates([
            id,
            { ...query, status, excludeFlagged: excludeFlagged || undefined },
          ])
        : api.organization.dashboard.affiliates([
            id,
            { ...query, status, excludeFlagged: excludeFlagged || undefined },
          ]),
    [
      orgId,
      {
        year: filters.year,
        month: filters.month,
        orderBy: filters.orderBy === "none" ? undefined : filters.orderBy,
        orderDir: filters.orderDir,
        offset: filters.offset,
        email: filters.email,
      },
    ] as const,
    {
      enabled: !!(!affiliate && orgId),
    }
  )

  const tableData = searchData?.rows ?? []
  const flaggedOnPage = tableData.filter(
    (r) => (r.flaggedCount ?? 0) > 0 || (r.maxSuspicionScore ?? 0) >= 70
  ).length
  const hasNext = searchData?.hasNext ?? false

  const { table } = useAppTable({
    data: tableData,
    columns,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
  })

  const statusOptions = [
    { value: "active", label: "Active" },
    { value: "pending", label: "Pending" },
    { value: "suspended", label: "Suspended" },
    { value: "rejected", label: "Rejected" },
  ]

  const viewOptions = [
    { value: "performance", label: "Performance" },
    {
      value: "fraud",
      label: "Fraud and risk",
      accessory:
        flaggedOnPage > 0 ? (
          <Badge tone="danger" size="sm">
            {flaggedOnPage}
          </Badge>
        ) : undefined,
    },
  ]

  return (
    <div className={styles.pageStack}>
      {showHeader && (
        <header className={styles.headerRow}>
          <div className={styles.headerCopy}>
            <h1 className={styles.pageTitle}>Affiliates</h1>
            <p className={styles.pageSubtitle}>
              Track and manage affiliate performance and risk signals.
            </p>
          </div>
          <div className={styles.headerActions}>
            <AffiliateDateRangeControl affiliate={false} />
          </div>
        </header>
      )}

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderCopy}>
            <h2 className={styles.cardTitle}>{cardTitle}</h2>
            <p className={styles.cardMeta}>
              Monitor partner performance, payouts, and risk signals.
            </p>
          </div>
          {!showHeader && (
            <div className={styles.inlineControl}>
              <MonthSelect
                value={{ year: filters.year, month: filters.month }}
                onChange={(year, month) =>
                  setFilters({ year, month, offset: 1 })
                }
                affiliate={false}
              />
            </div>
          )}
        </div>

        {mode === "default" && (
          <div className={styles.filterBar}>
            <div className={styles.inlineControl}>
              <ShieldAlert
                size={16}
                strokeWidth={1.75}
                style={{ color: "var(--text-muted)" }}
                aria-hidden="true"
              />
              <SegmentedControl
                label="Affiliate status"
                options={statusOptions}
                value={status}
                onValueChange={(v) => {
                  setStatus(v as AffiliateStatus)
                  setFilters({ offset: 1 })
                }}
              />
            </div>
            <div className={styles.inlineControl}>
              <SegmentedControl
                label="Affiliate view"
                options={viewOptions}
                value={viewMode}
                onValueChange={(v) => setViewMode(v as AffiliateTableView)}
              />
            </div>
          </div>
        )}

        <TableTop
          filters={{
            orderBy: filters.orderBy,
            orderDir: filters.orderDir,
            email: filters.email,
          }}
          onOrderChange={(orderBy, orderDir) =>
            setFilters({ orderBy, orderDir })
          }
          leftActions={<SyncNotice />}
          rightActions={
            mode !== "top" && (
              <div
                style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
              >
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setOpenUpdate(true)}
                >
                  <Mail size={15} strokeWidth={1.75} aria-hidden="true" />
                  Update
                </Button>
                <Button type="button" onClick={() => setOpenInvite(true)}>
                  <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
                  Invite
                </Button>
              </div>
            )
          }
          orderOptions={orderOptions}
          onEmailChange={(email) => setFilters({ email: email || undefined })}
          affiliate={false}
          table={table}
        />

        <div className={styles.tableScroll}>
          <TableView
            isPending={searchPending}
            error={searchError}
            table={table}
            affiliate={false}
            columns={columns}
            tableEmptyText="No affiliates found."
          />
        </div>

        {mode === "default" && (
          <PaginationControls
            offset={filters.offset}
            tableDataLength={tableData.length}
            hasNext={hasNext}
            setFilters={setFilters}
          />
        )}
      </section>

      <AppDialog
        open={openInvite}
        onOpenChange={setOpenInvite}
        title="Invite affiliate"
        description="Send an invitation to join your affiliate program."
        confirmText="Send invitation"
        confirmLoading={inviteMutation.isPending}
        onConfirm={form.handleSubmit(onInviteSubmit)}
        affiliate={false}
      >
        <Form {...form}>
          <form style={{ display: "grid", gap: 16 }}>
            <InputField
              control={form.control}
              name="email"
              label="Affiliate email"
              placeholder="name@company.com"
              type="email"
              autoComplete="email"
              affiliate={false}
            />
            <TextareaField
              control={form.control}
              name="message"
              label="Personal message"
              placeholder="Write a short note inviting this partner"
              rows={4}
              affiliate={false}
            />
          </form>
        </Form>
      </AppDialog>

      <AppDialog
        open={!!selectedAffiliateId}
        onOpenChange={(open) => !open && setSelectedAffiliateId(null)}
        title="Affiliate profile"
        description="Review affiliate background and promotion strategy."
        affiliate={false}
        showFooter={false}
        maxWidth={540}
      >
        {detailPending ? (
          <div style={{ display: "grid", gap: 16 }}>
            <Skeleton lines={2} avatar label="Loading affiliate profile" />
            <Skeleton lines={4} label="Loading affiliate details" />
          </div>
        ) : affiliateDetail ? (
          <AffiliateDetails data={affiliateDetail} />
        ) : null}
      </AppDialog>

      <AffiliateUpdateDialog
        open={openUpdate}
        onOpenChange={setOpenUpdate}
        orgId={orgId}
        isTeam={isTeam}
      />

      <AffiliateAnalysisDialog
        orgId={orgId}
        affiliateId={analysisAffiliateId}
        isTeam={isTeam}
        currency={tableData[0]?.currency ?? "USD"}
        onOpenChange={(open) => !open && setAnalysisAffiliateId(null)}
      />
    </div>
  )
}
