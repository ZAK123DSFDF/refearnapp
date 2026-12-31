"use client"

import * as React from "react"
import { useMemo, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQueryClient } from "@tanstack/react-query"
import { Plus } from "lucide-react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Form } from "@/components/ui/form"
import { TableTop } from "@/components/ui-custom/TableTop"
import { useQueryFilter } from "@/hooks/useQueryFilter"
import PaginationControls from "@/components/ui-custom/PaginationControls"
import { useAppQuery } from "@/hooks/useAppQuery"
import { TableView } from "@/components/ui-custom/TableView"
import {
  createDomains,
  deleteDomain,
  makeDomainPrimary,
  toggleDomainActive,
  toggleDomainRedirect,
  verifyDomain,
} from "@/app/(organization)/organization/[orgId]/dashboard/manageDomains/action"
import { manageDomainsColumns } from "@/components/pages/Dashboard/manageDomains/manageDomainsColumns"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import {
  createTeamDomains,
  deleteTeamDomain,
  makeTeamDomainPrimary,
  toggleTeamDomainActive,
  toggleTeamDomainRedirect,
  verifyTeamDomain,
} from "@/app/(organization)/organization/[orgId]/teams/dashboard/manageDomains/action"
import { AppDialog } from "@/components/ui-custom/AppDialog"
import { DomainInputField } from "@/components/ui-custom/DomainInputField"
import { DomainCreateForm, domainCreateSchema } from "@/lib/schema/domainSchema"
import { DomainInputType } from "@/lib/types/internal/createDomainType"
import { useAppMutation } from "@/hooks/useAppMutation"
import {
  DomainActionState,
  useDomainActionMeta,
} from "@/hooks/useDomainActionDialog"
import { FeatureDemo } from "@/components/ui-custom/FeatureDemo"
import { api } from "@/lib/apiClient"
import { useAppTable } from "@/hooks/useAppTable"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"
import domainStyles from "@/components/ui-custom/ui-chunk2.module.css"

interface AffiliatesTableManageDomainsProps {
  orgId: string
  affiliate: boolean
  isTeam?: boolean
}

export function ManageDomainsTable({
  orgId,
  affiliate = false,
  isTeam = false,
}: AffiliatesTableManageDomainsProps) {
  useVerifyTeamSession(orgId, isTeam)
  const isSelfHosted = process.env.NEXT_PUBLIC_SELF_HOSTED === "true"

  const [domainType, setDomainType] = useState<DomainInputType | null>(null)
  const [open, setOpen] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [actionDialog, setActionDialog] = useState<DomainActionState | null>(
    null
  )

  const actionMeta = useDomainActionMeta(actionDialog)
  const domainForm = useForm<DomainCreateForm>({
    resolver: zodResolver(domainCreateSchema),
    defaultValues: { defaultDomain: "" },
  })
  const { filters, setFilters } = useQueryFilter({ emailKey: "domain" })

  const createManageDomains = isTeam ? createTeamDomains : createDomains
  const toggleManageDomainActive = isTeam
    ? toggleTeamDomainActive
    : toggleDomainActive
  const makeManageDomainPrimary = isTeam
    ? makeTeamDomainPrimary
    : makeDomainPrimary
  const toggleManageDomainRedirect = isTeam
    ? toggleTeamDomainRedirect
    : toggleDomainRedirect
  const deleteManageDomain = isTeam ? deleteTeamDomain : deleteDomain
  const verifyManageDomain = isTeam ? verifyTeamDomain : verifyDomain
  const queryClient = useQueryClient()

  const { data, error, isPending } = useAppQuery(
    ["org-domains", orgId, filters.offset, filters.email],
    (id, query) =>
      isTeam
        ? api.organization.teams.dashboard.manageDomains([id, query])
        : api.organization.dashboard.manageDomains([id, query]),
    [orgId, { offset: filters.offset, domain: filters.email }] as const,
    { enabled: !!orgId }
  )

  const toggleActiveMutation = useAppMutation(toggleManageDomainActive, {
    affiliate,
  })
  const makePrimaryMutation = useAppMutation(makeManageDomainPrimary, {
    affiliate,
  })
  const toggleRedirectMutation = useAppMutation(toggleManageDomainRedirect, {
    affiliate,
  })
  const deleteDomainMutation = useAppMutation(deleteManageDomain, { affiliate })
  const verifyDnsMutation = useAppMutation(verifyManageDomain, { affiliate })
  const createDomainMutation = useAppMutation(createManageDomains, {
    affiliate,
  })

  const handleConfirmAction = () => {
    if (!actionDialog) return
    const { domainId, type } = actionDialog

    const onSuccess = () => {
      queryClient.invalidateQueries({ queryKey: ["org-domains", orgId] })
      setActionDialog(null)
    }

    switch (type) {
      case "activate":
        toggleActiveMutation.mutate(
          { orgId, domainId, nextActive: true },
          { onSuccess }
        )
        break
      case "deactivate":
        toggleActiveMutation.mutate(
          { orgId, domainId, nextActive: false },
          { onSuccess }
        )
        break
      case "make-primary":
        makePrimaryMutation.mutate({ orgId, domainId }, { onSuccess })
        break
      case "enable-redirect":
        toggleRedirectMutation.mutate(
          { orgId, domainId, nextRedirect: true },
          { onSuccess }
        )
        break
      case "disable-redirect":
        toggleRedirectMutation.mutate(
          { orgId, domainId, nextRedirect: false },
          { onSuccess }
        )
        break
      case "verify-dns":
        verifyDnsMutation.mutate({ orgId, domainId }, { onSuccess })
        break
      case "delete":
        deleteDomainMutation.mutate({ orgId, domainId }, { onSuccess })
        break
    }
  }

  const tableData = useMemo(() => data?.rows ?? [], [data])
  const hasNext = data?.hasNext ?? false

  const columns = useMemo(
    () =>
      manageDomainsColumns({
        onToggleActive: (id, isActive, domainName) =>
          setActionDialog({
            domainId: id,
            domainName,
            type: isActive ? "deactivate" : "activate",
          }),
        onMakePrimary: (id, domainName) =>
          setActionDialog({ domainId: id, domainName, type: "make-primary" }),
        onToggleRedirect: (id, isRedirect, domainName) =>
          setActionDialog({
            domainId: id,
            domainName,
            type: isRedirect ? "disable-redirect" : "enable-redirect",
          }),
        onDelete: (id, domainName) =>
          setActionDialog({ domainId: id, domainName, type: "delete" }),
        onVerifyDns: (id) => {
          const row = tableData.find((d) => d.id === id)
          if (!row) return
          setActionDialog({
            type: "verify-dns",
            domainId: id,
            domainName: row.domainName,
            domainType: row.type,
          })
        },
      }),
    [tableData]
  )

  const { table } = useAppTable({
    data: tableData,
    columns,
    manualPagination: true,
    manualFiltering: true,
  })

  return (
    <div className={styles.pageStack}>
      <header className={styles.headerRow}>
        <div className={styles.headerCopy}>
          <h1 className={styles.pageTitle}>Domains</h1>
          <p className={styles.pageSubtitle}>
            Connect and verify custom domains for your affiliate portal.
          </p>
        </div>
        <div className={styles.headerActions}>
          <FeatureDemo
            videoId="04d5b016ea60451ca8942a49f5154961"
            title="Domain setup guide"
            description="Learn how to add and verify your custom domains or subdomains."
            affiliate={affiliate}
          />
          <Button type="button" onClick={() => setOpen(true)}>
            <Plus size={15} strokeWidth={1.75} aria-hidden="true" />
            Add domain
          </Button>
        </div>
      </header>

      <section className={styles.card}>
        <div className={styles.cardHeader}>
          <div className={styles.cardHeaderCopy}>
            <h2 className={styles.cardTitle}>Connected domains</h2>
            <p className={styles.cardMeta}>
              Manage DNS verification, redirects, and your primary portal URL.
            </p>
          </div>
        </div>

        <TableTop
          filters={{ email: filters.email }}
          onEmailChange={(value) =>
            setFilters({
              email: value ? value.replace(/^https?:\/\//, "") : undefined,
            })
          }
          affiliate={false}
          onOrderChange={() => {}}
          table={table}
          placeholder="Search domains"
          hideOrder
        />

        <div className={styles.tableScroll}>
          <TableView
            isPending={isPending}
            error={error}
            table={table}
            columns={table.getAllColumns()}
            affiliate={false}
            tableEmptyText="No domains found."
          />
        </div>

        <PaginationControls
          offset={filters.offset}
          tableDataLength={tableData.length}
          hasNext={hasNext}
          setFilters={setFilters}
        />
      </section>

      <AppDialog
        open={open}
        onOpenChange={setOpen}
        title="Add domain"
        description="Add a new domain or subdomain to your organization."
        confirmText="Add domain"
        onConfirm={() => formRef.current?.requestSubmit()}
        affiliate={affiliate}
        confirmLoading={createDomainMutation.isPending}
      >
        <Form {...domainForm}>
          <form
            ref={formRef}
            onSubmit={domainForm.handleSubmit((values) => {
              if (!domainType) return
              createDomainMutation.mutate(
                {
                  orgId,
                  domain: values.defaultDomain,
                  domainType,
                },
                {
                  onSuccess: () => {
                    queryClient.invalidateQueries({
                      queryKey: ["org-domains", orgId],
                    })
                    domainForm.reset()
                    setOpen(false)
                  },
                }
              )
            })}
          >
            <DomainInputField
              control={domainForm.control}
              form={domainForm}
              onDomainTypeChange={setDomainType}
            />
          </form>
        </Form>
      </AppDialog>

      <AppDialog
        open={!!actionDialog}
        onOpenChange={(isOpen) => !isOpen && setActionDialog(null)}
        title={
          actionDialog?.type === "verify-dns"
            ? "Verify domain DNS"
            : actionMeta?.title
        }
        description={
          actionDialog?.type === "verify-dns"
            ? "Add this DNS record at your domain provider, then verify."
            : actionMeta?.description
        }
        confirmText={
          actionDialog?.type === "verify-dns"
            ? "Verify domain"
            : actionMeta?.confirmText
        }
        confirmColor={actionMeta?.color}
        onConfirm={handleConfirmAction}
        affiliate={affiliate}
        confirmLoading={
          verifyDnsMutation.isPending ||
          toggleActiveMutation.isPending ||
          makePrimaryMutation.isPending ||
          toggleRedirectMutation.isPending ||
          deleteDomainMutation.isPending
        }
      >
        {actionDialog?.type === "verify-dns" && (
          <div className={domainStyles.dnsStack}>
            {isSelfHosted && (
              <Alert tone="warning" title="Self-hosted setup">
                If you use Cloudflare, set Proxy status to DNS only (grey cloud)
                before clicking Verify domain.
              </Alert>
            )}

            <div className={domainStyles.dnsBox}>
              {actionDialog.domainType === "CUSTOM_DOMAIN" ? (
                <>
                  <div className={domainStyles.dnsRow}>
                    <span className={domainStyles.dnsKey}>Type:</span>
                    <span>A</span>
                  </div>
                  <div className={domainStyles.dnsRow}>
                    <span className={domainStyles.dnsKey}>Name:</span>
                    <span>@</span>
                  </div>
                  <div className={domainStyles.dnsRow}>
                    <span className={domainStyles.dnsKey}>Value:</span>
                    <span>
                      {isSelfHosted
                        ? process.env.NEXT_PUBLIC_VPS_IP || "YOUR_VPS_IP"
                        : "216.198.79.1"}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className={domainStyles.dnsRow}>
                    <span className={domainStyles.dnsKey}>Type:</span>
                    <span>CNAME</span>
                  </div>
                  <div className={domainStyles.dnsRow}>
                    <span className={domainStyles.dnsKey}>Name:</span>
                    <span>{actionDialog.domainName?.split(".")[0]}</span>
                  </div>
                  <div className={domainStyles.dnsRow}>
                    <span className={domainStyles.dnsKey}>Value:</span>
                    <span>
                      {isSelfHosted
                        ? process.env.NEXT_PUBLIC_CNAME_TARGET ||
                          process.env.NEXT_PUBLIC_APP_DOMAIN ||
                          "yourdomain.com"
                        : "cname.vercel-dns.com"}
                    </span>
                  </div>
                </>
              )}
            </div>

            <p className={domainStyles.confirmHint}>
              DNS changes may take a few minutes to propagate.
              {isSelfHosted
                ? " Docker with Caddy issues SSL on the first HTTPS request."
                : ""}
            </p>
          </div>
        )}
      </AppDialog>
    </div>
  )
}
