"use client"

import * as React from "react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import MonthSelect from "@/components/ui-custom/MonthSelect"
import { TableTop } from "@/components/ui-custom/TableTop"
import { AffiliatesColumns } from "@/components/pages/Dashboard/Affiliates/AffiliatesColumns"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import PaginationControls from "@/components/ui-custom/PaginationControls"
import { useAppQuery } from "@/hooks/useAppQuery"
import { TableView } from "@/components/ui-custom/TableView"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import { api } from "@/lib/apiClient"
import { Form } from "@/components/ui/form"
import { useAppTable } from "@/hooks/useAppTable"
import { OrderBy } from "@/lib/types/analytics/orderTypes"
import z from "zod"
import { useMemo, useState } from "react"
import {
  inviteTeamAffiliateAction,
  updateTeamAffiliateStatusAction,
} from "@/app/(organization)/organization/[orgId]/teams/dashboard/affiliates/action"
import {
  inviteAffiliateAction,
  updateAffiliateStatusAction,
} from "@/app/(organization)/organization/[orgId]/dashboard/affiliates/action"
import { useAppMutation } from "@/hooks/useAppMutation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Mail, Plus } from "lucide-react"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { InputField, TextareaField } from "@/components/Auth/FormFields"
import { AffiliateUpdateDialog } from "@/components/ui-custom/AffiliateUpdateDialog"
import { AffiliateDetails } from "./AffiliateDetails"
import { AffiliateAnalysisDialog } from "./AffiliateAnalysisDialog"
import { Skeleton } from "@/components/ui/skeleton"
import { useQueryClient } from "@tanstack/react-query"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AffiliateStatus } from "@/db/schema"
import { SyncNotice } from "@/components/ui-custom/SyncNotice"
import { ShieldAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import { AffiliateTableView } from "@/components/pages/Dashboard/Affiliates/AffiliatesColumns"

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
  email: z.string().email("Valid email required"),
  message: z.string().min(1, "Message is required"),
})
export default function AffiliatesTable({
  orgId,
  cardTitle = "Overview of all affiliate activities",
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
        queryClient
          .invalidateQueries({
            queryKey: [isTeam ? "team-affiliates" : "org-affiliates", orgId],
          })
          .then(() => console.log("invalidated"))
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

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      {showHeader && (
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div>
              <h1 className="text-3xl font-bold">Affiliates</h1>
              <p className="text-muted-foreground">
                Track and manage your affiliate performance metrics
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Table Card */}
      <Card>
        <CardHeader className="flex flex-row items-center gap-4 md:justify-between">
          <CardTitle className="min-[320px]:text-lg">{cardTitle}</CardTitle>
          <MonthSelect
            value={{ year: filters.year, month: filters.month }}
            onChange={(year, month) => setFilters({ year, month })}
            affiliate={false}
          />
        </CardHeader>
        <CardContent>
          {mode === "default" && (
            <div className="border-b border-slate-100 mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Tabs
                value={status}
                onValueChange={(v) => {
                  setStatus(v as AffiliateStatus)
                  setFilters({ offset: 1 })
                }}
                className="w-full sm:w-auto"
              >
                <TabsList className="h-auto p-0 bg-transparent gap-6">
                  <TabsTrigger
                    value="active"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-0 pb-3 text-xs font-semibold text-slate-500 data-[state=active]:text-indigo-600 transition-all"
                  >
                    Active
                  </TabsTrigger>
                  <TabsTrigger
                    value="pending"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-0 pb-3 text-xs font-semibold text-slate-500 data-[state=active]:text-indigo-600 transition-all"
                  >
                    Pending
                  </TabsTrigger>
                  <TabsTrigger
                    value="suspended"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-0 pb-3 text-xs font-semibold text-slate-500 data-[state=active]:text-indigo-600 transition-all"
                  >
                    Suspended
                  </TabsTrigger>
                  <TabsTrigger
                    value="rejected"
                    className="rounded-none border-b-2 border-transparent data-[state=active]:border-indigo-600 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-0 pb-3 text-xs font-semibold text-slate-500 data-[state=active]:text-indigo-600 transition-all"
                  >
                    Rejected
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="inline-flex items-center rounded-lg border bg-muted/50 p-0.5 shrink-0 w-fit mb-2 sm:mb-1.5">
                <button
                  type="button"
                  onClick={() => setViewMode("performance")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap",
                    viewMode === "performance"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Performance
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("fraud")}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5",
                    viewMode === "fraud"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  Fraud & Risk
                  {flaggedOnPage > 0 && (
                    <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 leading-none">
                      {flaggedOnPage}
                    </span>
                  )}
                </button>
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
                <div className="grid grid-cols-2 gap-2 w-full sm:flex">
                  <Button
                    variant="outline"
                    className="w-full px-2"
                    onClick={() => setOpenUpdate(true)}
                  >
                    <Mail className="w-4 h-4 mr-2" />
                    <span className="text-xs">Update</span>
                  </Button>
                  <Button
                    className="w-full px-2"
                    onClick={() => setOpenInvite(true)}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    <span className="text-xs">Invite</span>
                  </Button>
                </div>
              )
            }
            orderOptions={orderOptions}
            onEmailChange={(email) => setFilters({ email: email || undefined })}
            affiliate={false}
            table={table}
          />

          <TableView
            isPending={searchPending}
            error={searchError}
            table={table}
            affiliate={false}
            columns={columns}
            tableEmptyText="No Affiliates found."
          />

          {mode === "default" && (
            <PaginationControls
              offset={filters.offset}
              tableDataLength={tableData.length}
              hasNext={hasNext}
              setFilters={setFilters}
            />
          )}
        </CardContent>
      </Card>
      <AppDialog
        open={openInvite}
        onOpenChange={setOpenInvite}
        title="Invite Affiliate"
        description="Invite an affiliate to join your affiliate program."
        confirmText="Send Invitation"
        confirmLoading={inviteMutation.isPending}
        onConfirm={form.handleSubmit(onInviteSubmit)}
        affiliate={false}
      >
        <Form {...form}>
          <form className="space-y-4">
            <InputField
              control={form.control}
              name="email"
              label="Affiliate Email"
              placeholder="affiliate@example.com"
              type="email"
              affiliate={false}
            />
            <TextareaField
              control={form.control}
              name="message"
              label="Personal Message"
              placeholder="Hey! Join our program..."
              rows={4}
              affiliate={false}
            />
          </form>
        </Form>
      </AppDialog>

      <AppDialog
        open={!!selectedAffiliateId}
        onOpenChange={(open) => !open && setSelectedAffiliateId(null)}
        title="Affiliate Profile"
        description="Review affiliate background and promotion strategy."
        affiliate={false}
        showFooter={false}
      >
        {detailPending ? (
          <div className="space-y-4 p-4">
            <div className="flex items-center gap-4">
              <Skeleton className="h-12 w-12 rounded-full" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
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
