<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"

type RangeKey = "7d" | "30d" | "90d"

interface AffiliateRow {
  id: string
  name: string
  initials: string
  channel: string
  revenue: string
  pending: string
  held: string
  eligible: string
}

const ranges: { key: RangeKey; label: string }[] = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "90d", label: "90 days" },
]

const rangeData: Record<
  RangeKey,
  {
    dollars: number
    cents: string
    inflow: string
    payouts: string
    labels: string[]
    points: number[]
    payoutEligible: string
    payoutHeld: string
    payoutProgress: number
    flagged: number
    pendingReview: number
    inboxAmount: string
    couponsSynced: number
    couponsConverted: number
    couponsActive: number
  }
> = {
  "7d": {
    dollars: 31420,
    cents: "65",
    inflow: "$8.4K",
    payouts: "-$1.1K",
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    points: [28, 36, 33, 52, 61, 58, 74],
    payoutEligible: "$1,940.00",
    payoutHeld: "$820.00",
    payoutProgress: 70,
    flagged: 0,
    pendingReview: 3,
    inboxAmount: "$210",
    couponsSynced: 18,
    couponsConverted: 94,
    couponsActive: 14,
  },
  "30d": {
    dollars: 124860,
    cents: "42",
    inflow: "$28.4K",
    payouts: "-$4.2K",
    labels: ["Mar 4", "Mar 9", "Mar 14", "Mar 19", "Mar 24"],
    points: [22, 31, 29, 44, 48, 42, 58, 66, 61, 79, 84],
    payoutEligible: "$4,820.50",
    payoutHeld: "$1,640.00",
    payoutProgress: 75,
    flagged: 2,
    pendingReview: 9,
    inboxAmount: "$340",
    couponsSynced: 18,
    couponsConverted: 412,
    couponsActive: 14,
  },
  "90d": {
    dollars: 348910,
    cents: "18",
    inflow: "$84.2K",
    payouts: "-$12.8K",
    labels: ["Jan 10", "Jan 28", "Feb 14", "Mar 4", "Mar 24"],
    points: [18, 24, 34, 31, 46, 52, 50, 68, 72, 81, 90],
    payoutEligible: "$11,290.00",
    payoutHeld: "$2,910.00",
    payoutProgress: 79,
    flagged: 3,
    pendingReview: 14,
    inboxAmount: "$890",
    couponsSynced: 24,
    couponsConverted: 1184,
    couponsActive: 19,
  },
}

const affiliates: AffiliateRow[] = [
  {
    id: "northstar",
    name: "Northstar Labs",
    initials: "NL",
    channel: "Newsletter",
    revenue: "$42,180.00",
    pending: "$1,840.00",
    held: "$620.00",
    eligible: "$1,220.00",
  },
  {
    id: "kieran",
    name: "Kieran Brooks",
    initials: "KB",
    channel: "YouTube",
    revenue: "$29,410.50",
    pending: "$1,120.00",
    held: "$310.00",
    eligible: "$810.00",
  },
  {
    id: "claire",
    name: "Claire Patel",
    initials: "CP",
    channel: "Agency",
    revenue: "$22,845.12",
    pending: "$940.50",
    held: "$220.00",
    eligible: "$720.50",
  },
  {
    id: "foundry",
    name: "SaaS Foundry",
    initials: "SF",
    channel: "Blog & SEO",
    revenue: "$18,904.80",
    pending: "$1,520.00",
    held: "$380.00",
    eligible: "$1,140.00",
  },
  {
    id: "hannah",
    name: "Hannah Lin",
    initials: "HL",
    channel: "Community",
    revenue: "$11,520.00",
    pending: "$410.00",
    held: "$110.00",
    eligible: "$300.00",
  },
]

const navItems = [
  { id: "overview", label: "Overview", badge: "" },
  { id: "affiliates", label: "Affiliates", badge: "9" },
  { id: "payouts", label: "Payouts", badge: "" },
  { id: "referrals", label: "Referrals", badge: "" },
  { id: "coupons", label: "Coupons", badge: "" },
  { id: "domains", label: "Domains", badge: "" },
  { id: "migration", label: "Migration", badge: "" },
  { id: "integrations", label: "Integrations", badge: "" },
  { id: "settings", label: "Settings", badge: "" },
]

const quickActions = [
  { id: "invite", label: "Invite", primary: true },
  { id: "payout", label: "Pay affiliates", primary: false },
  { id: "csv", label: "Export CSV", primary: false },
  { id: "migrate", label: "Migrate", primary: false },
  { id: "connect", label: "Integrations", primary: false },
]

const activeRange = ref<RangeKey>("30d")
const activeNav = ref("overview")
const activeAffiliateIndex = ref(3)
const chartReady = ref(false)
const hoveredPointIndex = ref<number | null>(null)
const isPaused = ref(false)
const reduceMotion = ref(false)
const displayedDollars = ref(rangeData["30d"].dollars)

let cycleTimer: number | null = null
let rafId: number | null = null

const current = computed(() => rangeData[activeRange.value])
const formattedDollars = computed(() =>
  displayedDollars.value.toLocaleString("en-US")
)

// Build smooth SVG polyline + area path in a 460x170 viewBox
const chartWidth = 460
const chartHeight = 160
const chartPadTop = 18
const chartPadBottom = 14

const coords = computed(() => {
  const pts = current.value.points
  const stepX = chartWidth / (pts.length - 1)
  return pts.map((val, idx) => ({
    x: Number((idx * stepX).toFixed(2)),
    y: Number(
      (
        chartHeight -
        chartPadBottom -
        (val / 100) * (chartHeight - chartPadTop - chartPadBottom)
      ).toFixed(2)
    ),
    value: val,
  }))
})

const linePath = computed(() => {
  const pts = coords.value
  if (pts.length === 0) return ""
  return pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ")
})

const areaPath = computed(() => {
  const pts = coords.value
  if (pts.length === 0) return ""
  const last = pts[pts.length - 1]
  return `${linePath.value} L ${last.x} ${chartHeight} L 0 ${chartHeight} Z`
})

const hoveredPoint = computed(() => {
  if (hoveredPointIndex.value === null) return null
  return coords.value[hoveredPointIndex.value] ?? null
})

const hoveredValueLabel = computed(() => {
  if (hoveredPointIndex.value === null) return ""
  const share = (current.value.points[hoveredPointIndex.value] ?? 50) / 100
  const est = Math.round((current.value.dollars / 10) * (0.4 + share))
  return `$${est.toLocaleString("en-US")}`
})

function animateNumber(target: number) {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  if (reduceMotion.value) {
    displayedDollars.value = target
    return
  }
  const start = displayedDollars.value
  const diff = target - start
  if (diff === 0) return
  const duration = 420
  const startTime = performance.now()

  const tick = (now: number) => {
    const progress = Math.min(1, (now - startTime) / duration)
    // Smooth ease-out cubic, no overshoot
    const eased = 1 - Math.pow(1 - progress, 3)
    displayedDollars.value = Math.round(start + diff * eased)
    if (progress < 1) {
      rafId = requestAnimationFrame(tick)
    } else {
      displayedDollars.value = target
      rafId = null
    }
  }
  rafId = requestAnimationFrame(tick)
}

watch(activeRange, (next) => {
  hoveredPointIndex.value = null
  animateNumber(rangeData[next].dollars)
})

function selectAffiliate(idx: number) {
  activeAffiliateIndex.value = idx
  isPaused.value = true
}

function resumeCycle() {
  isPaused.value = false
}

onMounted(() => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)")
  reduceMotion.value = media.matches
  chartReady.value = true

  if (!reduceMotion.value) {
    displayedDollars.value = Math.round(rangeData["30d"].dollars * 0.72)
    animateNumber(rangeData["30d"].dollars)

    cycleTimer = window.setInterval(() => {
      if (!isPaused.value) {
        activeAffiliateIndex.value =
          (activeAffiliateIndex.value + 1) % affiliates.length
      }
    }, 3200)
  }
})

onBeforeUnmount(() => {
  if (cycleTimer !== null) clearInterval(cycleTimer)
  if (rafId !== null) cancelAnimationFrame(rafId)
})
</script>

<template>
  <div
    class="preview-frame"
    aria-label="Interactive preview of the RefearnApp organization dashboard"
  >
    <div class="shell">
      <!-- Sidebar (Mercury layout) -->
      <aside class="sidebar" aria-label="Dashboard preview navigation">
        <div class="workspace-head">
          <span class="workspace-mark" aria-hidden="true">R</span>
          <span class="workspace-name">RefearnApp Demo</span>
        </div>

        <nav class="side-nav">
          <button
            v-for="item in navItems"
            :key="item.id"
            type="button"
            class="side-item"
            :data-active="activeNav === item.id || undefined"
            @click="activeNav = item.id"
          >
            <span class="side-dot" aria-hidden="true"></span>
            <span class="side-label">{{ item.label }}</span>
            <span v-if="item.badge" class="side-badge tabular">{{
              item.badge
            }}</span>
          </button>
        </nav>

        <div class="side-footer">
          <span class="sample-caption">Sample data</span>
        </div>
      </aside>

      <!-- Main panel -->
      <div class="main">
        <!-- Top bar -->
        <div class="topbar">
          <div class="search-pill" aria-hidden="true">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <span>Search affiliates, payouts, or coupons</span>
            <kbd>⌘K</kbd>
          </div>

          <div class="top-right">
            <span class="top-chip">Pay affiliates</span>
            <span class="top-avatar" aria-hidden="true">A</span>
          </div>
        </div>

        <!-- Content canvas -->
        <div class="content">
          <div class="greeting-row">
            <h2 class="greeting">Welcome, Alex</h2>

            <div class="action-row" role="group" aria-label="Quick actions">
              <button
                v-for="action in quickActions"
                :key="action.id"
                type="button"
                class="action-pill"
                :data-primary="action.primary || undefined"
                @click="
                  activeNav =
                    action.id === 'payout'
                      ? 'payouts'
                      : action.id === 'connect'
                        ? 'integrations'
                        : action.id === 'migrate'
                          ? 'migration'
                          : 'overview'
                "
              >
                {{ action.label }}
              </button>
            </div>
          </div>

          <!-- Top 2-column Mercury grid -->
          <div class="hero-grid">
            <!-- Left: Attributed revenue chart card -->
            <div class="panel chart-panel">
              <div class="panel-head">
                <div class="label-row">
                  <span class="panel-label">Attributed revenue</span>
                  <span class="verified-mark" aria-hidden="true">
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="3"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    >
                      <path d="M20 6 9 17l-5-5"></path>
                    </svg>
                  </span>
                </div>

                <div
                  class="range-toggle"
                  role="group"
                  aria-label="Select date range"
                >
                  <button
                    v-for="r in ranges"
                    :key="r.key"
                    type="button"
                    class="range-btn"
                    :aria-pressed="activeRange === r.key"
                    @click="activeRange = r.key"
                  >
                    {{ r.label }}
                  </button>
                </div>
              </div>

              <div class="balance-row">
                <p class="balance tabular">
                  ${{ formattedDollars }}<span class="balance-cents"
                    >.{{ current.cents }}</span
                  >
                </p>
              </div>

              <div class="delta-row">
                <span class="range-caption">
                  {{
                    ranges.find((r) => r.key === activeRange)?.label
                  }}
                  summary
                </span>
                <div class="deltas tabular">
                  <span class="delta-in">↗ {{ current.inflow }}</span>
                  <span class="delta-out">↙ {{ current.payouts }}</span>
                </div>
              </div>

              <div
                class="chart-wrap"
                @mouseleave="hoveredPointIndex = null"
              >
                <svg
                  class="chart-svg"
                  :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="Attributed revenue trend chart"
                >
                  <defs>
                    <linearGradient
                      id="refearnArea"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stop-color="var(--accent)"
                        stop-opacity="0.16"
                      ></stop>
                      <stop
                        offset="100%"
                        stop-color="var(--accent)"
                        stop-opacity="0"
                      ></stop>
                    </linearGradient>
                  </defs>

                  <path :d="areaPath" fill="url(#refearnArea)" class="area-path" />
                  <path
                    :d="linePath"
                    fill="none"
                    stroke="var(--accent)"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    pathLength="100"
                    class="line-path"
                    :data-ready="chartReady || undefined"
                  />

                  <line
                    v-if="hoveredPoint"
                    :x1="hoveredPoint.x"
                    :x2="hoveredPoint.x"
                    :y1="hoveredPoint.y"
                    :y2="chartHeight"
                    stroke="var(--border-strong)"
                    stroke-dasharray="3 3"
                    stroke-width="1"
                  />
                  <circle
                    v-if="hoveredPoint"
                    :cx="hoveredPoint.x"
                    :cy="hoveredPoint.y"
                    r="4"
                    fill="var(--surface)"
                    stroke="var(--accent)"
                    stroke-width="2"
                  />
                </svg>

                <!-- Interactive hover columns -->
                <div class="hit-grid" aria-hidden="true">
                  <button
                    v-for="(pt, idx) in coords"
                    :key="idx"
                    type="button"
                    class="hit-col"
                    tabindex="-1"
                    @mouseenter="hoveredPointIndex = idx"
                  ></button>
                </div>

                <div
                  v-if="hoveredPoint"
                  class="chart-tooltip tabular"
                  :style="{
                    left: `${Math.min(82, Math.max(18, (hoveredPoint.x / chartWidth) * 100))}%`,
                  }"
                >
                  {{ hoveredValueLabel }}
                </div>
              </div>

              <div class="x-labels tabular">
                <span v-for="lbl in current.labels" :key="lbl">{{ lbl }}</span>
              </div>
            </div>

            <!-- Right: Top affiliates list with floating dark breakdown popover -->
            <div
              class="panel affiliates-panel"
              @mouseleave="resumeCycle"
            >
              <div class="panel-head">
                <span class="panel-label">Top affiliates</span>
                <span class="panel-meta">Eligible balance</span>
              </div>

              <ul class="affiliate-list">
                <li
                  v-for="(aff, idx) in affiliates"
                  :key="aff.id"
                  class="affiliate-item"
                >
                  <button
                    type="button"
                    class="affiliate-row"
                    :data-selected="activeAffiliateIndex === idx || undefined"
                    @mouseenter="selectAffiliate(idx)"
                    @focus="selectAffiliate(idx)"
                    @click="selectAffiliate(idx)"
                  >
                    <span class="aff-left">
                      <span class="aff-avatar" aria-hidden="true">{{
                        aff.initials
                      }}</span>
                      <span class="aff-copy">
                        <span class="aff-name">{{ aff.name }}</span>
                        <span class="aff-channel">{{ aff.channel }}</span>
                      </span>
                    </span>
                    <span class="aff-amount tabular">{{ aff.revenue }}</span>
                  </button>

                  <!-- Mercury-style dark floating breakdown popover -->
                  <div
                    v-if="activeAffiliateIndex === idx"
                    class="floating-popover"
                    role="status"
                  >
                    <div class="pop-row">
                      <span class="pop-label">Pending</span>
                      <span class="pop-val tabular">{{ aff.pending }}</span>
                    </div>
                    <div class="pop-row">
                      <span class="pop-label">Held (45d)</span>
                      <span class="pop-val tabular">{{ aff.held }}</span>
                    </div>
                    <div class="pop-divider"></div>
                    <div class="pop-row">
                      <span class="pop-label-strong">Eligible</span>
                      <span class="pop-val-strong tabular">{{
                        aff.eligible
                      }}</span>
                    </div>
                  </div>
                </li>
              </ul>

              <div class="panel-foot">
                <span class="foot-count tabular">+12</span>
                <span class="foot-label">View all affiliates</span>
              </div>
            </div>
          </div>

          <!-- Bottom 3-column strip (matches Mercury proportions) -->
          <div class="strip-grid">
            <!-- Payout run card -->
            <div class="panel strip-card">
              <div class="strip-head">
                <span class="panel-label">Next payout run</span>
                <span class="strip-tag">Auto</span>
              </div>
              <p class="strip-value tabular">{{ current.payoutEligible }}</p>
              <div class="progress-track" aria-hidden="true">
                <div
                  class="progress-fill"
                  :style="{ width: `${current.payoutProgress}%` }"
                ></div>
              </div>
              <div class="progress-legend tabular">
                <span>Eligible</span>
                <span>Held {{ current.payoutHeld }}</span>
              </div>
              <div class="strip-foot">
                <span class="foot-muted">Tremendous &amp; PayPal · 1st</span>
                <span class="foot-link">Preview</span>
              </div>
            </div>

            <!-- Fraud & Risk card -->
            <div class="panel strip-card">
              <div class="strip-head">
                <span class="panel-label">Fraud and risk</span>
                <span class="strip-tag">Live</span>
              </div>
              <div class="mini-metrics tabular">
                <div>
                  <span class="mini-label">Pending</span>
                  <span class="mini-val">{{ current.pendingReview }}</span>
                </div>
                <div>
                  <span class="mini-label">Flagged</span>
                  <span
                    class="mini-val"
                    :data-danger="current.flagged > 0 || undefined"
                    >{{ current.flagged }}</span
                  >
                </div>
                <div>
                  <span class="mini-label">Hold days</span>
                  <span class="mini-val">45</span>
                </div>
              </div>
              <div class="strip-foot">
                <span class="foot-muted tabular">
                  {{ current.flagged }} items · {{ current.inboxAmount }}
                </span>
                <span class="foot-link">Review ›</span>
              </div>
            </div>

            <!-- Coupons & Links card -->
            <div class="panel strip-card">
              <div class="strip-head">
                <span class="panel-label">Coupons and links</span>
                <span class="strip-tag">Synced</span>
              </div>
              <div class="mini-metrics tabular">
                <div>
                  <span class="mini-label">Synced</span>
                  <span class="mini-val">{{ current.couponsSynced }}</span>
                </div>
                <div>
                  <span class="mini-label">Converted</span>
                  <span class="mini-val">{{ current.couponsConverted }}</span>
                </div>
              </div>
              <div class="strip-foot">
                <span class="foot-muted tabular">
                  {{ current.couponsActive }} active codes
                </span>
                <span class="foot-link">View ›</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
  .preview-frame {
    width: 100%;
    border: 1px solid var(--border);
    border-radius: var(--radius-surface);
    background: var(--surface);
    overflow: hidden;
  }

  .shell {
    display: grid;
    grid-template-columns: 196px minmax(0, 1fr);
    min-height: 520px;
    background: var(--background);
  }

  /* Sidebar */
  .sidebar {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-3);
    background: var(--surface);
    border-right: 1px solid var(--border-subtle);
  }

  .workspace-head {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
  }

  .workspace-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    background: var(--foreground);
    color: var(--surface);
    font-family: var(--font-display);
    font-size: var(--text-xs);
    font-weight: 500;
  }

  .workspace-name {
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--foreground);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .side-nav {
    display: grid;
    gap: 2px;
  }

  .side-item {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
    height: 32px;
    padding-inline: var(--space-2);
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .side-item:hover {
    background: var(--surface-muted);
    color: var(--foreground);
  }

  .side-item[data-active] {
    background: var(--accent-subtle);
    color: var(--accent-strong);
  }

  .side-dot {
    width: 6px;
    height: 6px;
    border-radius: var(--radius-pill);
    background: currentColor;
    opacity: 0.45;
    flex: none;
  }

  .side-item[data-active] .side-dot {
    opacity: 1;
  }

  .side-label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .side-badge {
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: var(--text-xs);
  }

  .side-footer {
    margin-top: auto;
    padding: var(--space-2);
  }

  .sample-caption {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  /* Main */
  .main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--background);
  }

  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-6);
    border-bottom: 1px solid var(--border-subtle);
    background: var(--surface);
  }

  .search-pill {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex: 1;
    max-width: 340px;
    height: 32px;
    padding-inline: var(--space-3);
    border: 1px solid var(--border);
    border-radius: 10px;
    color: var(--text-muted);
    font-size: var(--text-xs);
  }

  .search-pill span {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .search-pill kbd {
    padding: 1px 5px;
    border: 1px solid var(--border);
    border-radius: 5px;
    font-family: var(--font-body);
    font-size: 11px;
    color: var(--text-muted);
  }

  .top-right {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .top-chip {
    padding: 5px 12px;
    border-radius: var(--radius-pill);
    background: var(--surface-muted);
    color: var(--foreground);
    font-size: var(--text-xs);
    font-weight: 500;
    white-space: nowrap;
  }

  .top-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-pill);
    background: var(--surface-muted);
    border: 1px solid var(--border);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 500;
  }

  /* Content */
  .content {
    display: grid;
    gap: var(--space-4);
    padding: var(--space-5) var(--space-6) var(--space-6);
    min-width: 0;
  }

  .greeting-row {
    display: grid;
    gap: var(--space-3);
  }

  .greeting {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    color: var(--foreground);
  }

  .action-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .action-pill {
    height: 30px;
    padding-inline: var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--foreground);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard);
  }

  .action-pill:hover {
    background: var(--surface-muted);
    border-color: var(--border-strong);
  }

  .action-pill[data-primary] {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-foreground);
  }

  .action-pill[data-primary]:hover {
    background: var(--accent-strong);
  }

  /* 2-column hero grid */
  .hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
    gap: var(--space-4);
    align-items: stretch;
  }

  .panel {
    position: relative;
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: calc(var(--radius-surface) - 8px);
    background: var(--surface);
    padding: var(--space-5);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .label-row {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .panel-label {
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--foreground);
  }

  .panel-meta {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .verified-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border-radius: var(--radius-pill);
    background: var(--accent-subtle);
    color: var(--accent);
  }

  .range-toggle {
    display: inline-flex;
    padding: 2px;
    border: 1px solid var(--border-subtle);
    border-radius: 10px;
    background: var(--background);
  }

  .range-btn {
    height: 24px;
    padding-inline: 8px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-body);
    font-size: var(--text-xs);
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .range-btn[aria-pressed="true"] {
    background: var(--surface);
    color: var(--foreground);
    box-shadow: var(--shadow-resting);
  }

  .balance-row {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
  }

  .balance {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-4xl);
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    line-height: 1.05;
    color: var(--foreground);
  }

  .balance-cents {
    font-size: var(--text-xl);
    color: var(--text-secondary);
  }

  .delta-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-xs);
  }

  .range-caption {
    color: var(--text-muted);
  }

  .deltas {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
    font-weight: 500;
  }

  .delta-in {
    color: var(--success);
  }

  .delta-out {
    color: var(--text-secondary);
  }

  /* Chart */
  .chart-wrap {
    position: relative;
    height: 152px;
    width: 100%;
    margin-top: auto;
  }

  .chart-svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .line-path {
    stroke-dasharray: 100;
    stroke-dashoffset: 100;
    transition: stroke-dashoffset 900ms var(--ease-spring);
  }

  .line-path[data-ready] {
    stroke-dashoffset: 0;
  }

  .hit-grid {
    position: absolute;
    inset: 0;
    display: flex;
  }

  .hit-col {
    flex: 1;
    border: 0;
    padding: 0;
    background: transparent;
    cursor: crosshair;
  }

  .chart-tooltip {
    position: absolute;
    top: 4px;
    transform: translateX(-50%);
    padding: 4px 8px;
    border-radius: 8px;
    background: var(--floating-ink-bg);
    color: var(--floating-ink-fg);
    font-size: var(--text-xs);
    font-weight: 500;
    box-shadow: var(--shadow-floating);
    pointer-events: none;
    white-space: nowrap;
  }

  .x-labels {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: var(--text-muted);
  }

  /* Affiliates panel + dark popover */
  .affiliate-list {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .affiliate-item {
    position: relative;
  }

  .affiliate-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--foreground);
    font-family: var(--font-body);
    cursor: pointer;
    text-align: left;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .affiliate-row:hover,
  .affiliate-row[data-selected] {
    background: var(--surface-muted);
  }

  .aff-left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .aff-avatar {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border);
    background: var(--background);
    color: var(--text-secondary);
    font-size: 11px;
    font-weight: 500;
    flex: none;
  }

  .aff-copy {
    display: grid;
    min-width: 0;
  }

  .aff-name {
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--foreground);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .aff-channel {
    font-size: 11px;
    color: var(--text-muted);
  }

  .aff-amount {
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--foreground);
    white-space: nowrap;
  }

  .floating-popover {
    position: absolute;
    right: 10px;
    bottom: calc(100% + 6px);
    z-index: 10;
    width: 196px;
    padding: 10px 12px;
    border: 1px solid var(--floating-ink-border);
    border-radius: 12px;
    background: var(--floating-ink-bg);
    color: var(--floating-ink-fg);
    box-shadow: var(--shadow-floating);
    pointer-events: none;
    animation: popIn 200ms var(--ease-spring) both;
  }

  @keyframes popIn {
    from {
      opacity: 0;
      transform: translateY(4px) scale(0.98);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .pop-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: var(--text-xs);
    line-height: 1.65;
  }

  .pop-label {
    color: var(--floating-ink-muted);
  }

  .pop-val {
    color: var(--floating-ink-fg);
    font-weight: 400;
  }

  .pop-divider {
    height: 1px;
    background: var(--floating-ink-border);
    margin-block: 5px;
  }

  .pop-label-strong,
  .pop-val-strong {
    color: var(--floating-ink-fg);
    font-weight: 500;
  }

  .panel-foot {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: auto;
    padding-top: var(--space-2);
    border-top: 1px solid var(--border-subtle);
  }

  .foot-count {
    padding: 2px 7px;
    border-radius: var(--radius-pill);
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 500;
  }

  .foot-label {
    font-size: var(--text-xs);
    font-weight: 500;
    color: var(--text-secondary);
  }

  /* Bottom 3-column strip */
  .strip-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: stretch;
  }

  .strip-card {
    padding: var(--space-4);
    gap: var(--space-3);
  }

  .strip-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .strip-tag {
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 500;
  }

  .strip-value {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-2xl);
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    color: var(--foreground);
  }

  .progress-track {
    width: 100%;
    height: 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-muted);
    overflow: hidden;
  }

  .progress-fill {
    height: 100%;
    border-radius: var(--radius-pill);
    background: var(--accent);
    transition: width 360ms var(--ease-spring);
  }

  .progress-legend {
    display: flex;
    justify-content: space-between;
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .mini-metrics {
    display: flex;
    gap: var(--space-5);
  }

  .mini-metrics > div {
    display: grid;
    gap: 2px;
  }

  .mini-label {
    font-size: var(--text-xs);
    color: var(--text-muted);
  }

  .mini-val {
    font-family: var(--font-display);
    font-size: var(--text-xl);
    font-weight: 500;
    color: var(--foreground);
  }

  .mini-val[data-danger] {
    color: var(--danger);
  }

  .strip-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: auto;
    padding-top: var(--space-2);
    border-top: 1px solid var(--border-subtle);
    font-size: var(--text-xs);
  }

  .foot-muted {
    color: var(--text-muted);
  }

  .foot-link {
    color: var(--accent-strong);
    font-weight: 500;
    white-space: nowrap;
  }

  /* Responsive */
  @media (max-width: 1024px) {
    .shell {
      grid-template-columns: minmax(0, 1fr);
    }

    .sidebar {
      display: none;
    }

    .hero-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .strip-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .floating-popover {
      position: static;
      width: 100%;
      margin-top: var(--space-2);
      box-shadow: none;
    }
  }

  @media (max-width: 640px) {
    .topbar {
      padding-inline: var(--space-4);
    }

    .top-chip {
      display: none;
    }

    .content {
      padding: var(--space-4);
    }

    .panel {
      padding: var(--space-4);
    }

    .balance {
      font-size: var(--text-3xl);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .line-path,
    .progress-fill,
    .side-item,
    .action-pill,
    .range-btn,
    .affiliate-row {
      transition: none;
    }

    .line-path {
      stroke-dashoffset: 0;
    }

    .floating-popover {
      animation: none;
    }
  }
</style>
