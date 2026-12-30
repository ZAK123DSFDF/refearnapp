"use client"

import { useMemo, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  CreditCard,
  FolderOpen,
  Link2,
  Menu,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react"
import { Avatar } from "@/components/arc/avatar/avatar"
import { Badge } from "@/components/arc/badge/badge"
import {
  BarChart,
  type BarChartDatum,
} from "@/components/arc/bar-chart/bar-chart"
import { Button } from "@/components/arc/button/button"
import {
  DateRangePicker,
  type DateRange,
} from "@/components/arc/date-range-picker/date-range-picker"
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu"
import { EmptyState } from "@/components/arc/empty-state/empty-state"
import {
  LineChart,
  type LineChartDatum,
} from "@/components/arc/line-chart/line-chart"
import { MetricCard } from "@/components/arc/metric-card/metric-card"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import {
  SortableDataTable,
  type DataColumn,
} from "@/components/arc/sortable-data-table/sortable-data-table"
import styles from "./dashboard-lab.module.css"

type Variation = "mercury" | "grid"
type ChartView = "line" | "bar"
type DataMode = "ready" | "empty"

type ReferralRow = {
  id: string
  date: string
  isoDate: string
  customer: string
  plan: string
  saleAmount: number
  commission: number
  status: "paid" | "approved" | "pending"
}

const navItems = [
  { id: "analytics", label: "Analytics", icon: BarChart3, active: true },
  { id: "referrals", label: "Referrals", icon: Users, active: false },
  { id: "payouts", label: "Payouts", icon: Wallet, active: false },
  { id: "assets", label: "Assets", icon: FolderOpen, active: false },
  { id: "links", label: "Tracking links", icon: Link2, active: false },
  { id: "settings", label: "Settings", icon: Settings, active: false },
]

const defaultRange: DateRange = {
  start: new Date(2026, 2, 1),
  end: new Date(2026, 2, 28),
}

const sampleSeries = [
  {
    key: "2026-03-01",
    label: "Mar 1",
    axisLabel: "Mar 1",
    earnings: 120,
    clicks: 84,
  },
  {
    key: "2026-03-04",
    label: "Mar 4",
    axisLabel: "Mar 4",
    earnings: 240,
    clicks: 112,
  },
  {
    key: "2026-03-07",
    label: "Mar 7",
    axisLabel: "Mar 7",
    earnings: 190,
    clicks: 98,
  },
  {
    key: "2026-03-10",
    label: "Mar 10",
    axisLabel: "Mar 10",
    earnings: 310,
    clicks: 146,
  },
  {
    key: "2026-03-13",
    label: "Mar 13",
    axisLabel: "Mar 13",
    earnings: 280,
    clicks: 132,
  },
  {
    key: "2026-03-16",
    label: "Mar 16",
    axisLabel: "Mar 16",
    earnings: 430,
    clicks: 194,
  },
  {
    key: "2026-03-19",
    label: "Mar 19",
    axisLabel: "Mar 19",
    earnings: 390,
    clicks: 175,
  },
  {
    key: "2026-03-22",
    label: "Mar 22",
    axisLabel: "Mar 22",
    earnings: 510,
    clicks: 221,
  },
  {
    key: "2026-03-25",
    label: "Mar 25",
    axisLabel: "Mar 25",
    earnings: 460,
    clicks: 204,
  },
  {
    key: "2026-03-28",
    label: "Mar 28",
    axisLabel: "Mar 28",
    earnings: 590,
    clicks: 248,
  },
]

const sampleReferrals: ReferralRow[] = [
  {
    id: "ref-101",
    date: "Mar 28",
    isoDate: "2026-03-28",
    customer: "Northstar Labs",
    plan: "Pro annual",
    saleAmount: 1188,
    commission: 237.6,
    status: "pending",
  },
  {
    id: "ref-102",
    date: "Mar 24",
    isoDate: "2026-03-24",
    customer: "Harbour Studio",
    plan: "Growth monthly",
    saleAmount: 299,
    commission: 59.8,
    status: "approved",
  },
  {
    id: "ref-103",
    date: "Mar 19",
    isoDate: "2026-03-19",
    customer: "Kestrel Systems",
    plan: "Pro annual",
    saleAmount: 1188,
    commission: 237.6,
    status: "paid",
  },
  {
    id: "ref-104",
    date: "Mar 14",
    isoDate: "2026-03-14",
    customer: "Loomis Commerce",
    plan: "Starter annual",
    saleAmount: 468,
    commission: 93.6,
    status: "paid",
  },
  {
    id: "ref-105",
    date: "Mar 08",
    isoDate: "2026-03-08",
    customer: "Alder Health",
    plan: "Growth monthly",
    saleAmount: 299,
    commission: 59.8,
    status: "approved",
  },
]

const currencyFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
})

const currencyCentsFmt = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const shortDateFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
})

const statusTone: Record<
  ReferralRow["status"],
  "success" | "info" | "warning"
> = {
  paid: "success",
  approved: "info",
  pending: "warning",
}

const statusLabel: Record<ReferralRow["status"], string> = {
  paid: "Paid",
  approved: "Approved",
  pending: "Pending",
}

const chartOptions = [
  { value: "line", label: "Trend" },
  { value: "bar", label: "Bars" },
]

const dataModeOptions = [
  { value: "ready", label: "Sample data" },
  { value: "empty", label: "Empty state" },
]

const referralColumns: DataColumn<ReferralRow>[] = [
  { key: "customer", label: "Customer", sortable: true },
  { key: "plan", label: "Plan", sortable: true },
  { key: "date", label: "Date", sortable: true },
  {
    key: "saleAmount",
    label: "Sale",
    numeric: true,
    sortable: true,
    render: (value) => currencyCentsFmt.format(Number(value ?? 0)),
  },
  {
    key: "commission",
    label: "Commission",
    numeric: true,
    sortable: true,
    render: (value) => currencyCentsFmt.format(Number(value ?? 0)),
  },
  {
    key: "status",
    label: "Status",
    sortable: true,
    render: (value) => {
      const status = value as ReferralRow["status"]
      return (
        <Badge tone={statusTone[status]} size="sm">
          {statusLabel[status]}
        </Badge>
      )
    },
  },
]

function BrandLogo() {
  return (
    <div className={styles.orgBrand}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect width="24" height="24" rx="7" fill="currentColor" />
        <path
          d="M8.5 16V8h4.2c1.8 0 2.8 1 2.8 2.5 0 1.2-.7 2-1.8 2.3L15.8 16h-2l-1.9-2.9h-1.6V16H8.5zm1.8-4.5h2.2c.8 0 1.2-.4 1.2-1s-.4-1-1.2-1h-2.2v2z"
          fill="var(--surface)"
        />
      </svg>
      <span className={styles.orgName}>Acme Partners</span>
    </div>
  )
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className={styles.sidebarInner}>
      <div className={styles.sidebarTop}>
        <BrandLogo />
      </div>

      <nav className={styles.navList} aria-label="Affiliate dashboard">
        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              className={`${styles.navItem} ${item.active ? styles.navItemActive : ""}`}
              aria-current={item.active ? "page" : undefined}
              onClick={onNavigate}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
              {item.id === "referrals" && (
                <span className={styles.navCount}>5</span>
              )}
            </button>
          )
        })}
      </nav>

      <div className={styles.sidebarFooter}>
        <div className={styles.profileRow}>
          <Avatar name="Jane Doe" size="sm" status="online" />
          <div className={styles.profileCopy}>
            <span className={styles.profileName}>Jane Doe</span>
            <span className={styles.profileEmail}>jane@example.com</span>
          </div>
        </div>
        <DropdownMenu
          label="Account"
          items={[
            { label: "Profile settings" },
            { label: "Payout method" },
            { label: "Sign out", destructive: true, separatorBefore: true },
          ]}
        />
      </div>
    </div>
  )
}

export default function AffiliateDashboardLabPage() {
  const [variation, setVariation] = useState<Variation>("mercury")
  const [chartView, setChartView] = useState<ChartView>("line")
  const [dataMode, setDataMode] = useState<DataMode>("ready")
  const [range, setRange] = useState<DateRange>(defaultRange)
  const [copied, setCopied] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const periodLabel = `${shortDateFmt.format(range.start)} to ${shortDateFmt.format(range.end)}`

  const filteredSeries = useMemo(() => {
    const startKey = `${range.start.getFullYear()}-${String(range.start.getMonth() + 1).padStart(2, "0")}-${String(range.start.getDate()).padStart(2, "0")}`
    const endKey = `${range.end.getFullYear()}-${String(range.end.getMonth() + 1).padStart(2, "0")}-${String(range.end.getDate()).padStart(2, "0")}`
    const inside = sampleSeries.filter(
      (point) => point.key >= startKey && point.key <= endKey
    )
    return inside.length > 0 ? inside : sampleSeries
  }, [range])

  const filteredReferrals = useMemo(() => {
    if (dataMode === "empty") return []
    const startKey = `${range.start.getFullYear()}-${String(range.start.getMonth() + 1).padStart(2, "0")}-${String(range.start.getDate()).padStart(2, "0")}`
    const endKey = `${range.end.getFullYear()}-${String(range.end.getMonth() + 1).padStart(2, "0")}-${String(range.end.getDate()).padStart(2, "0")}`
    const inside = sampleReferrals.filter(
      (row) => row.isoDate >= startKey && row.isoDate <= endKey
    )
    return inside.length > 0 ? inside : sampleReferrals
  }, [dataMode, range])

  const totalEarnings = useMemo(
    () => filteredSeries.reduce((sum, item) => sum + item.earnings, 0),
    [filteredSeries]
  )
  const totalClicks = useMemo(
    () => filteredSeries.reduce((sum, item) => sum + item.clicks, 0),
    [filteredSeries]
  )

  const lineData: LineChartDatum[] = useMemo(
    () =>
      filteredSeries.map((point) => ({
        key: point.key,
        label: point.label,
        axisLabel: point.axisLabel,
        values: {
          earnings: point.earnings,
          clicks: point.clicks,
        },
      })),
    [filteredSeries]
  )

  const barData: BarChartDatum[] = useMemo(
    () =>
      filteredSeries.map((point) => ({
        key: point.key,
        label: point.label,
        axisLabel: point.axisLabel,
        value: point.earnings,
      })),
    [filteredSeries]
  )

  const [wholeEarnings, centsEarnings] = currencyCentsFmt
    .format(totalEarnings + 0.4)
    .split(".")

  function handleCopyLink() {
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <SidebarContent />
      </aside>

      {mobileNavOpen && (
        <div className={styles.mobileDrawerBackdrop}>
          <div className={styles.mobileDrawer}>
            <div className={styles.mobileDrawerHead}>
              <BrandLogo />
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
              >
                <X size={16} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
            <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
          </div>
        </div>
      )}

      <div className={styles.workspace}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              className={styles.mobileMenuBtn}
              aria-label="Open navigation menu"
              onClick={() => setMobileNavOpen(true)}
            >
              <Menu size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <DateRangePicker
              label="Reporting range"
              value={range}
              onChange={setRange}
            />
          </div>

          <div className={styles.topbarRight}>
            <Button variant="secondary" size="sm" onClick={handleCopyLink}>
              {copied ? (
                <Check size={16} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
              )}
              {copied ? "Link copied" : "Copy referral link"}
            </Button>
          </div>
        </header>

        <main className={styles.page}>
          <header className={styles.pageHeader}>
            <div className={styles.greetingBlock}>
              <h1 className={styles.pageTitle}>Welcome, Jane</h1>
              <p className={styles.pageSubtitle}>
                Sample preview data for {periodLabel}.
              </p>
            </div>

            <div className={styles.actionRow}>
              <Button>
                <Wallet size={16} strokeWidth={1.75} aria-hidden="true" />
                Request payout
              </Button>
              <Button variant="secondary" onClick={handleCopyLink}>
                <Link2 size={16} strokeWidth={1.75} aria-hidden="true" />
                {copied ? "Copied" : "Share link"}
              </Button>
              <Button variant="secondary">
                <CreditCard size={16} strokeWidth={1.75} aria-hidden="true" />
                Payout method
              </Button>
            </div>
          </header>

          {variation === "mercury" ? (
            <>
              <section
                className={styles.mercuryTopGrid}
                aria-label="Earnings overview"
              >
                <article className={styles.card}>
                  <div className={styles.balanceHeader}>
                    <div className={styles.balanceCopy}>
                      <span className={styles.cardLabel}>
                        Commission earned
                      </span>
                      <div className={styles.heroAmount}>
                        <span>{wholeEarnings}</span>
                        <span className={styles.heroCents}>
                          .{centsEarnings}
                        </span>
                      </div>
                      <span className={styles.cardMeta}>{periodLabel}</span>
                    </div>

                    <SegmentedControl
                      label="Chart view"
                      options={chartOptions}
                      value={chartView}
                      onValueChange={(next) => setChartView(next as ChartView)}
                    />
                  </div>

                  {dataMode === "empty" ? (
                    <EmptyState
                      title="No earnings yet"
                      description="Share your referral link to track clicks and commissions here."
                    />
                  ) : chartView === "line" ? (
                    <LineChart
                      label="Earnings over time"
                      data={lineData}
                      series={[
                        { key: "earnings", label: "Earnings ($)" },
                        {
                          key: "clicks",
                          label: "Clicks",
                          dashed: true,
                          area: false,
                        },
                      ]}
                      height={220}
                    />
                  ) : (
                    <BarChart
                      label="Commission earned"
                      period={periodLabel}
                      data={barData}
                      averageLabel="Period average"
                      valueLabel="Earnings"
                      categoryLabel="Date"
                      height={220}
                      formatValue={(value) => currencyFmt.format(value)}
                    />
                  )}
                </article>

                <article className={styles.card}>
                  <div className={styles.cardHeadSimple}>
                    <h2 className={styles.cardTitle}>Program summary</h2>
                    <Badge tone="info" size="sm">
                      Active
                    </Badge>
                  </div>

                  <dl className={styles.summaryList}>
                    <div className={styles.summaryRow}>
                      <dt>Available to withdraw</dt>
                      <dd className={styles.tabular}>$1,240.00</dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>Pending approval</dt>
                      <dd className={styles.tabular}>$237.60</dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>Lifetime paid</dt>
                      <dd className={styles.tabular}>$6,842.00</dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>Total clicks</dt>
                      <dd className={styles.tabular}>
                        {totalClicks.toLocaleString("en-US")}
                      </dd>
                    </div>
                    <div className={styles.summaryRow}>
                      <dt>Commission rate</dt>
                      <dd className={styles.tabular}>20% recurring</dd>
                    </div>
                  </dl>
                </article>
              </section>

              <section
                className={styles.bottomStrip}
                aria-label="Program highlights"
              >
                <article className={styles.card}>
                  <h2 className={styles.cardTitle}>Next payout</h2>
                  <p className={styles.stripValue}>$1,240.00</p>
                  <p className={styles.cardMeta}>
                    Scheduled for Apr 1 via Stripe
                  </p>
                </article>

                <article className={styles.card}>
                  <h2 className={styles.cardTitle}>Conversion rate</h2>
                  <p className={styles.stripValue}>4.8%</p>
                  <p className={styles.cardMeta}>
                    {filteredReferrals.length} referred signups in range
                  </p>
                </article>

                <article className={styles.card}>
                  <h2 className={styles.cardTitle}>Referral link</h2>
                  <p className={styles.monoLink}>
                    acme.refearnapp.com/?ref=jane
                  </p>
                  <p className={styles.cardMeta}>30-day attribution window</p>
                </article>
              </section>
            </>
          ) : (
            <>
              <section className={styles.kpiGrid} aria-label="Key metrics">
                <MetricCard
                  label="Commission earned (USD)"
                  value={totalEarnings}
                  change="+18%"
                  context={periodLabel}
                />
                <MetricCard
                  label="Total clicks"
                  value={totalClicks}
                  change="+12%"
                  context="vs previous period"
                />
                <MetricCard
                  label="Referred signups"
                  value={filteredReferrals.length}
                  change="+2"
                  context="attributed accounts"
                />
                <MetricCard
                  label="Conversion rate"
                  value={4.8}
                  suffix="%"
                  context="click to signup"
                />
              </section>

              <section className={styles.card} aria-label="Performance trend">
                <div className={styles.cardHeadSimple}>
                  <div>
                    <h2 className={styles.cardTitle}>Performance over time</h2>
                    <p className={styles.cardMeta}>{periodLabel}</p>
                  </div>
                  <SegmentedControl
                    label="Chart view"
                    options={chartOptions}
                    value={chartView}
                    onValueChange={(next) => setChartView(next as ChartView)}
                  />
                </div>

                {dataMode === "empty" ? (
                  <EmptyState
                    title="No performance data yet"
                    description="Adjust your date range or share your link to start recording clicks."
                  />
                ) : chartView === "line" ? (
                  <LineChart
                    label="Earnings and clicks"
                    data={lineData}
                    series={[
                      { key: "earnings", label: "Earnings ($)" },
                      {
                        key: "clicks",
                        label: "Clicks",
                        dashed: true,
                        area: false,
                      },
                    ]}
                    height={260}
                  />
                ) : (
                  <BarChart
                    label="Commission earned"
                    period={periodLabel}
                    data={barData}
                    averageLabel="Period average"
                    valueLabel="Earnings"
                    categoryLabel="Date"
                    height={260}
                    formatValue={(value) => currencyFmt.format(value)}
                  />
                )}
              </section>
            </>
          )}

          <section
            className={styles.tableSection}
            aria-labelledby="recent-referrals-heading"
          >
            <div className={styles.sectionHeader}>
              <h2 id="recent-referrals-heading" className={styles.sectionTitle}>
                Recent referrals
              </h2>
              <span className={styles.cardMeta}>
                {filteredReferrals.length} shown
              </span>
            </div>

            {filteredReferrals.length === 0 ? (
              <div className={styles.card}>
                <EmptyState
                  title="No referrals in this range"
                  description="Pick a wider date range or share your tracking link to earn your first commission."
                  action={
                    <Button variant="secondary" onClick={handleCopyLink}>
                      {copied ? "Link copied" : "Copy referral link"}
                    </Button>
                  }
                />
              </div>
            ) : (
              <SortableDataTable
                rows={filteredReferrals}
                columns={referralColumns}
                rowKey="id"
                caption="Recent referrals"
                defaultSort={{ key: "commission", direction: "desc" }}
                itemName={{ one: "referral", other: "referrals" }}
              />
            )}
          </section>
        </main>
      </div>

      <nav
        className={styles.switcher}
        aria-label="Dashboard design lab controls"
      >
        <div className={styles.switcherInfo}>
          <span className={styles.tabular}>
            {variation === "mercury" ? "1/2" : "2/2"}
          </span>
          <span className={styles.switcherSep} aria-hidden="true" />
          <span className={styles.switcherName}>
            {variation === "mercury" ? "Mercury balance" : "Overview grid"}
          </span>
        </div>

        <div className={styles.switcherControls}>
          <SegmentedControl
            label="Preview data state"
            options={dataModeOptions}
            value={dataMode}
            onValueChange={(next) => setDataMode(next as DataMode)}
          />

          <div className={styles.arrowGroup}>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label="Previous layout"
              onClick={() =>
                setVariation((v) => (v === "mercury" ? "grid" : "mercury"))
              }
            >
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label="Next layout"
              onClick={() =>
                setVariation((v) => (v === "mercury" ? "grid" : "mercury"))
              }
            >
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </nav>
    </div>
  )
}
