<script setup lang="ts">
import { ref } from "vue"

const activeIndex = ref<number | null>(0)

const faqData = [
  {
    question: "Can I self-host RefearnApp?",
    answer:
      "Yes. RefearnApp is open source and can be self-hosted on your own infrastructure (Docker, Coolify, or VPS). Our Pro and Ultimate plans cover Managed Cloud with zero-maintenance hosting, updates, backups, and priority support.",
  },
  {
    question: "Can I switch from Managed Cloud to self-hosted later?",
    answer:
      "Yes. You keep ownership of your data. If you start on Managed Cloud and move to your own servers later, we can help migrate your affiliate data with no lock-in.",
  },
  {
    question: "Which payment providers does RefearnApp support?",
    answer:
      "RefearnApp supports Stripe, Paddle, and Polar for subscription tracking, orders, refunds, and coupon attribution.",
  },
  {
    question: "How do I pay my affiliates?",
    answer:
      "You can run automated monthly payouts directly through Tremendous and PayPal on the 1st of every month, trigger payout batches manually after previewing eligible balances, or export CSV payout files and upload reports to reconcile.",
  },
  {
    question: "Can I migrate from Rewardful, Tolt, or FirstPromoter?",
    answer:
      "Yes. Built-in one-click migration imports affiliates, referral links, coupons, referrals, commissions, and historical paid payouts from Rewardful, Tolt, and FirstPromoter with guided domain and tracking cutover steps.",
  },
  {
    question: "Can I try RefearnApp for free?",
    answer:
      "Yes. Start a 14-day free trial on subscription plans to explore all features with no credit card required. One-time lifetime deals do not include a trial period and are offered for a limited time.",
  },
  {
    question: "Do you offer a money-back guarantee?",
    answer:
      "Yes. Both lifetime deals and subscription plans include a 30-day money-back guarantee. Contact support within 30 days for a full refund.",
  },
  {
    question: "Can I control how long affiliates earn commissions?",
    answer:
      "Yes. Configure exact commission durations (days, weeks, months, or years), hold periods before payouts become eligible, minimum payout thresholds, and first or last-click attribution.",
  },
]

const toggle = (index: number) => {
  activeIndex.value = activeIndex.value === index ? null : index
}
</script>

<template>
  <section id="faq" class="faq-section" aria-labelledby="faq-title">
    <div class="arc-container faq-inner">
      <div class="faq-head">
        <h2 id="faq-title" class="faq-title">Frequently asked questions</h2>
        <p class="faq-lede">
          Answers to common questions about hosting, tracking, and automated
          payouts.
        </p>
      </div>

      <div class="faq-list">
        <div
          v-for="(item, index) in faqData"
          :key="item.question"
          class="faq-item"
        >
          <button
            type="button"
            class="faq-trigger"
            :aria-expanded="activeIndex === index"
            @click="toggle(index)"
          >
            <span>{{ item.question }}</span>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              class="chevron"
              :data-open="activeIndex === index || undefined"
            >
              <path d="m6 9 6 6 6-6"></path>
            </svg>
          </button>

          <div
            class="faq-panel"
            :data-open="activeIndex === index || undefined"
          >
            <div class="faq-answer-wrap">
              <p class="faq-answer">{{ item.answer }}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
  .faq-section {
    padding-block: clamp(64px, 9vw, 112px);
    border-top: 1px solid var(--border-subtle);
    background: var(--surface);
  }

  .faq-inner {
    display: grid;
    gap: var(--space-10);
    max-width: 760px;
  }

  .faq-head {
    display: grid;
    justify-items: center;
    text-align: center;
    gap: var(--space-3);
  }

  .faq-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(var(--text-3xl), 4vw, var(--text-4xl));
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    line-height: var(--leading-display);
    color: var(--foreground);
  }

  .faq-lede {
    margin: 0;
    font-size: var(--text-base);
    color: var(--text-secondary);
  }

  .faq-list {
    border: 1px solid var(--border);
    border-radius: var(--radius-surface);
    background: var(--background);
    overflow: hidden;
  }

  .faq-item + .faq-item {
    border-top: 1px solid var(--border-subtle);
  }

  .faq-trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    width: 100%;
    padding: var(--space-5) var(--space-6);
    border: 0;
    background: transparent;
    color: var(--foreground);
    font-family: var(--font-body);
    font-size: var(--text-base);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .faq-trigger:hover {
    background: var(--surface);
  }

  .chevron {
    color: var(--text-muted);
    flex: none;
    transition: transform var(--duration-spring) var(--ease-spring);
  }

  .chevron[data-open] {
    transform: rotate(180deg);
  }

  .faq-panel {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transition:
      grid-template-rows var(--duration-spring) var(--ease-spring),
      opacity var(--duration-fast) var(--ease-standard);
  }

  .faq-panel[data-open] {
    grid-template-rows: 1fr;
    opacity: 1;
  }

  .faq-answer-wrap {
    overflow: hidden;
  }

  .faq-answer {
    margin: 0;
    padding: 0 var(--space-6) var(--space-5);
    font-size: var(--text-sm);
    line-height: 1.6;
    color: var(--text-secondary);
  }

  @media (prefers-reduced-motion: reduce) {
    .faq-trigger,
    .chevron,
    .faq-panel {
      transition: none;
    }
  }
</style>
