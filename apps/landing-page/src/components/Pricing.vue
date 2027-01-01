<script setup lang="ts">
import { ref, computed, onMounted, shallowRef } from "vue"
import { initializePaddle, type Paddle } from "@paddle/paddle-js"
import { PolarEmbedCheckout } from "@polar-sh/checkout/embed"
import { AVAILABLE_MODES, CURRENT_BILLING_MODE } from "../lib/pricing"
import { getBillingConfig } from "../lib/billing"

type BillingProvider = "polar" | "paddle"
const BILLING_PROVIDER = "polar" as BillingProvider

const availableModes = AVAILABLE_MODES
const billingMode = ref(CURRENT_BILLING_MODE)
const cycle = ref<"MONTHLY" | "YEARLY">("MONTHLY")
const activePaddle = shallowRef<Paddle | null>(null)

onMounted(async () => {
  if (BILLING_PROVIDER !== "paddle") return
  const { paddle } = getBillingConfig()
  const paddleInstance = await initializePaddle({
    token: paddle.token,
    environment: paddle.env,
    eventCallback: (event) => {
      if (event.name === "checkout.completed") {
        const txnId = event.data?.transaction_id
        window.location.href = `/signup?txn=${txnId}`
      }
    },
  })
  if (paddleInstance) activePaddle.value = paddleInstance
})

const handleAction = async (plan: "pro" | "ult") => {
  const cfg = getBillingConfig()
  if (billingMode.value === "PURCHASE") {
    if (BILLING_PROVIDER === "polar") {
      const link =
        plan === "pro" ? cfg.polar.pro_one_time : cfg.polar.ult_one_time
      await PolarEmbedCheckout.create(link, { theme: "light" })
      return
    }
    const priceId =
      plan === "pro" ? cfg.paddle.pro_one_time : cfg.paddle.ult_one_time
    if (!activePaddle.value) return
    activePaddle.value.Checkout.open({
      settings: { displayMode: "overlay", theme: "light" },
      items: [{ priceId, quantity: 1 }],
    })
  } else {
    window.location.href = "/signup"
  }
}

const featuresList = [
  { name: "Unlimited affiliate signups", pro: true, ultimate: true },
  { name: "Unlimited revenue from affiliates", pro: true, ultimate: true },
  {
    name: "Automated payouts (Tremendous and PayPal)",
    pro: true,
    ultimate: true,
  },
  { name: "Custom domain", pro: true, ultimate: true },
  { name: "Affiliate page customization", pro: true, ultimate: true },
  {
    name: "Integrate with Stripe, Paddle, and Polar",
    pro: true,
    ultimate: true,
  },
  { name: "Cookie attribution customization", pro: true, ultimate: true },
  { name: "Set commission durations", pro: true, ultimate: true },
  { name: "Coupon code tracking", pro: true, ultimate: true },
  { name: "Advanced analytics and reports", pro: true, ultimate: true },
  { name: "Two-sided incentives", pro: true, ultimate: true },
  { name: "1 organization", pro: true, ultimate: false, limitedOnPro: true },
  { name: "Unlimited organizations", pro: false, ultimate: true },
  {
    name: "Up to 3 team member invitations",
    pro: true,
    ultimate: false,
    limitedOnPro: true,
  },
  { name: "Unlimited team member invitations", pro: false, ultimate: true },
]

const communityFeatures = [
  "Unlimited affiliate tracking",
  "Self-host on your own infrastructure",
  "Unlimited affiliates and revenue attribution",
  "Automated payouts (Tremendous and PayPal)",
  "Customizable commission durations",
  "Cookie attribution settings",
  "Stripe, Paddle, and Polar integration",
  "Unlimited organizations",
  "Open-source codebase",
]

const enterpriseFeatures = [
  "Full-service data migration from existing platforms",
  "White-glove VPS setup and technical deployment",
  "Automated tax compliance and W-8 management for affiliate payouts",
  "Priority maintenance, support, and emergency response",
  "Custom integration and tailored API support",
  "Dedicated account manager",
]

const prices = computed(() => {
  if (billingMode.value === "PURCHASE") {
    return { pro: "$199", ult: "$299", suffix: "one-time", saved: null }
  }
  if (cycle.value === "MONTHLY") {
    return { pro: "$29", ult: "$39", suffix: "/ month", saved: null }
  }
  return {
    pro: "$24",
    ult: "$33",
    suffix: "/ month",
    saved: { pro: 58, ult: 78 },
  }
})
</script>

<template>
  <section id="pricing" class="pricing-section" aria-labelledby="pricing-title">
    <div class="arc-container pricing-inner">
      <header class="pricing-head">
        <h2 id="pricing-title" class="pricing-title">
          Pricing that grows with your program
        </h2>
        <p class="pricing-lede">
          Self-host free on your own infrastructure, or run on managed cloud
          with zero maintenance.
        </p>

        <div class="controls-stack">
          <div
            v-if="availableModes.length > 1"
            class="segmented"
            role="group"
            aria-label="Billing type"
          >
            <button
              type="button"
              class="seg-btn"
              :aria-pressed="billingMode === 'PURCHASE'"
              @click="
                billingMode = 'PURCHASE';
                cycle = 'MONTHLY';
              "
            >
              <span>One-time</span>
              <span class="badge-info">Limited offer</span>
            </button>
            <button
              type="button"
              class="seg-btn"
              :aria-pressed="billingMode === 'SUBSCRIPTION'"
              @click="billingMode = 'SUBSCRIPTION'"
            >
              <span>Subscription</span>
            </button>
          </div>

          <div
            v-if="billingMode === 'SUBSCRIPTION'"
            class="segmented"
            role="group"
            aria-label="Billing cycle"
          >
            <button
              type="button"
              class="seg-btn"
              :aria-pressed="cycle === 'MONTHLY'"
              @click="cycle = 'MONTHLY'"
            >
              Monthly
            </button>
            <button
              type="button"
              class="seg-btn"
              :aria-pressed="cycle === 'YEARLY'"
              @click="cycle = 'YEARLY'"
            >
              <span>Yearly</span>
              <span class="badge-success">2 months free</span>
            </button>
          </div>
        </div>
      </header>

      <!-- 3-column dashboard-matched pricing cards -->
      <div class="pricing-grid">
        <!-- Community -->
        <article class="plan-card">
          <div class="card-head">
            <h3 class="plan-name">Community</h3>
            <span class="badge-neutral">Self-hosted</span>
          </div>

          <div class="price-block">
            <div class="price-row">
              <span class="price-amount tabular">Free</span>
              <span class="price-suffix">forever</span>
            </div>
            <p class="savings-slot"></p>
          </div>

          <ul class="feature-list">
            <li
              v-for="feat in communityFeatures"
              :key="feat"
              class="feature-row"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="icon-check"
              >
                <path d="M20 6 9 17l-5-5"></path>
              </svg>
              <span>{{ feat }}</span>
            </li>
          </ul>

          <a href="/docs" class="plan-btn btn-secondary">View documentation</a>
        </article>

        <!-- Pro -->
        <article class="plan-card">
          <div class="card-head">
            <h3 class="plan-name">Pro</h3>
          </div>

          <div class="price-block">
            <div class="price-row">
              <span class="price-amount tabular">{{ prices.pro }}</span>
              <span class="price-suffix">{{ prices.suffix }}</span>
            </div>
            <p class="savings-slot tabular">
              {{ prices.saved ? `Save $${prices.saved.pro} / year` : "" }}
            </p>
          </div>

          <ul class="feature-list">
            <li
              v-for="f in featuresList.filter((item) => item.pro)"
              :key="f.name"
              class="feature-row"
              :data-limited="f.limitedOnPro || undefined"
            >
              <svg
                v-if="f.limitedOnPro"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="icon-minus"
              >
                <path d="M5 12h14"></path>
              </svg>
              <svg
                v-else
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="icon-check"
              >
                <path d="M20 6 9 17l-5-5"></path>
              </svg>
              <span>{{ f.name }}</span>
            </li>
          </ul>

          <button
            type="button"
            class="plan-btn btn-secondary"
            @click="handleAction('pro')"
          >
            {{
              billingMode === "PURCHASE" ? "Buy Pro plan" : "Start 14-day trial"
            }}
          </button>
        </article>

        <!-- Ultimate (matches dashboard highlight card) -->
        <article class="plan-card" data-highlight="true">
          <div class="card-head">
            <h3 class="plan-name">Ultimate</h3>
            <span class="badge-info">Most popular</span>
          </div>

          <div class="price-block">
            <div class="price-row">
              <span class="price-amount tabular">{{ prices.ult }}</span>
              <span class="price-suffix">{{ prices.suffix }}</span>
            </div>
            <p class="savings-slot tabular">
              {{ prices.saved ? `Save $${prices.saved.ult} / year` : "" }}
            </p>
          </div>

          <ul class="feature-list">
            <li
              v-for="f in featuresList.filter((item) => item.ultimate)"
              :key="f.name"
              class="feature-row"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="icon-check"
              >
                <path d="M20 6 9 17l-5-5"></path>
              </svg>
              <span>{{ f.name }}</span>
            </li>
          </ul>

          <button
            type="button"
            class="plan-btn btn-primary"
            @click="handleAction('ult')"
          >
            {{
              billingMode === "PURCHASE"
                ? "Buy Ultimate plan"
                : "Start 14-day trial"
            }}
          </button>
        </article>
      </div>

      <!-- Custom solutions (matches DashboardEnterpriseCard) -->
      <div class="enterprise-card">
        <div class="enterprise-body">
          <h3 class="plan-name">Custom solutions</h3>
          <p class="enterprise-text">
            Need something tailored? We partner with organizations for custom
            integrations, high-volume requirements, and specialized
            infrastructure.
          </p>
          <ul class="enterprise-list">
            <li
              v-for="f in enterpriseFeatures"
              :key="f"
              class="feature-row"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
                class="icon-check"
              >
                <path d="M20 6 9 17l-5-5"></path>
              </svg>
              <span>{{ f }}</span>
            </li>
          </ul>
        </div>
        <a href="/contact" class="contact-btn">Request a custom solution</a>
      </div>
    </div>
  </section>
</template>

<style scoped>
  .pricing-section {
    padding-block: clamp(64px, 9vw, 112px);
  }

  .pricing-inner {
    display: grid;
    gap: var(--space-10);
  }

  .pricing-head {
    display: grid;
    justify-items: center;
    text-align: center;
    gap: var(--space-4);
  }

  .pricing-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(var(--text-3xl), 4.5vw, var(--text-4xl));
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    line-height: var(--leading-display);
    color: var(--foreground);
    text-wrap: balance;
  }

  .pricing-lede {
    margin: 0;
    max-width: 52ch;
    font-size: var(--text-base);
    color: var(--text-secondary);
  }

  .controls-stack {
    display: grid;
    justify-items: center;
    gap: var(--space-3);
    padding-top: var(--space-2);
  }

  .segmented {
    display: inline-flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 2px;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--surface-muted);
  }

  .seg-btn {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--control-height-sm);
    padding-inline: var(--space-4);
    border: 0;
    border-radius: calc(var(--radius-control) - 4px);
    background: transparent;
    color: var(--text-secondary);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .seg-btn[aria-pressed="true"] {
    background: var(--surface);
    color: var(--foreground);
    box-shadow: var(--shadow-resting);
  }

  .badge-info,
  .badge-success,
  .badge-neutral {
    display: inline-flex;
    align-items: center;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--text-xs);
    font-weight: 500;
    white-space: nowrap;
  }

  .badge-info {
    background: var(--accent-subtle);
    color: var(--accent-strong);
  }

  .badge-success {
    background: var(--success-subtle);
    color: var(--success);
  }

  .badge-neutral {
    background: var(--surface-muted);
    color: var(--text-secondary);
  }

  .pricing-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: stretch;
  }

  .plan-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-6);
    border: 1px solid var(--border);
    border-radius: var(--radius-surface);
    background: var(--surface);
    min-width: 0;
  }

  .plan-card[data-highlight="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }

  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .plan-name {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-lg);
    font-weight: 500;
    color: var(--foreground);
  }

  .price-block {
    display: grid;
    gap: 2px;
  }

  .price-row {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .price-amount {
    font-family: var(--font-display);
    font-size: var(--text-4xl);
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    line-height: 1.05;
    color: var(--foreground);
  }

  .price-suffix {
    font-size: var(--text-sm);
    color: var(--text-muted);
  }

  .savings-slot {
    min-height: 1.25rem;
    margin: 0;
    font-size: var(--text-sm);
    color: var(--success);
  }

  .feature-list {
    display: grid;
    flex: 1;
    align-content: start;
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-5) 0 0;
    border-top: 1px solid var(--border-subtle);
    list-style: none;
  }

  .feature-row {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--foreground);
  }

  .feature-row[data-limited] {
    color: var(--text-muted);
  }

  .icon-check {
    flex: none;
    margin-top: 2px;
    color: var(--accent);
  }

  .icon-minus {
    flex: none;
    margin-top: 2px;
    color: var(--text-muted);
  }

  .plan-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: var(--control-height-lg);
    padding-inline: var(--space-4);
    border-radius: var(--radius-pill);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 500;
    text-decoration: none;
    cursor: pointer;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard),
      transform var(--duration-spring) var(--ease-spring);
  }

  .plan-btn:active {
    transform: scale(0.98);
  }

  .btn-primary {
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--accent-foreground);
  }

  .btn-primary:hover {
    background: var(--accent-strong);
    border-color: var(--accent-strong);
  }

  .btn-secondary {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--foreground);
  }

  .btn-secondary:hover {
    background: var(--surface-muted);
    border-color: var(--border-strong);
  }

  .enterprise-card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-6);
    padding: var(--space-6);
    border: 1px solid var(--border);
    border-radius: var(--radius-surface);
    background: var(--surface);
  }

  .enterprise-body {
    flex: 1;
    min-width: min(100%, 24rem);
  }

  .enterprise-text {
    margin: var(--space-1) 0 var(--space-4);
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  .enterprise-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .contact-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: var(--control-height-lg);
    padding-inline: var(--space-5);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--foreground);
    font-size: var(--text-sm);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .contact-btn:hover {
    background: var(--surface-muted);
  }

  @media (max-width: 980px) {
    .pricing-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .seg-btn,
    .plan-btn,
    .contact-btn {
      transition: none;
    }
  }
</style>
