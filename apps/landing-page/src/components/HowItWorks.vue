<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue"

const activeStep = ref(0)
const steps = [
  {
    number: "01",
    title: "Create your organization",
    description:
      "Configure commission rules, hold periods, and program access tailored to your SaaS.",
    video: "https://assets.refearnapp.com/v2/Step-1.mp4",
  },
  {
    number: "02",
    title: "Connect your web app",
    description:
      "Drop the tracking script into your frontend and begin capturing clicks and signups.",
    video: "https://assets.refearnapp.com/v2/Step-2.mp4",
  },
  {
    number: "03",
    title: "Connect payment provider",
    description:
      "Link Stripe, Paddle, or Polar to sync orders, subscriptions, refunds, and coupons.",
    video: "https://assets.refearnapp.com/v2/Step-3.mp4",
  },
  {
    number: "04",
    title: "Integrate checkout tracking",
    description:
      "Pass affiliate codes in checkout metadata so recurring sales attribute automatically.",
    video: "https://assets.refearnapp.com/v2/Step-4.mp4",
  },
  {
    number: "05",
    title: "Share affiliate portal",
    description:
      "Give partners a branded portal on your domain to generate links and track earnings.",
    video: "https://assets.refearnapp.com/v2/Step-5.mp4",
  },
  {
    number: "06",
    title: "Track and automate payouts",
    description:
      "Monitor analytics and pay eligible affiliates automatically via Tremendous or PayPal.",
    video: "https://assets.refearnapp.com/v2/Step-6.mp4",
  },
]

let observer: IntersectionObserver | null = null

const selectStep = (index: number) => {
  activeStep.value = index
}

const prevStep = () => {
  if (activeStep.value > 0) activeStep.value--
}

const nextStep = () => {
  if (activeStep.value < steps.length - 1) activeStep.value++
}

onMounted(() => {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)")
  if (media.matches) return

  observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const idx = Number((entry.target as HTMLElement).dataset.step)
          if (!Number.isNaN(idx)) activeStep.value = idx
        }
      })
    },
    { rootMargin: "-35% 0% -35% 0%", threshold: 0.1 }
  )

  document.querySelectorAll(".hiw-step-observe").forEach((el) => {
    observer?.observe(el)
  })
})

onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>

<template>
  <section id="how-it-works" class="hiw-section" aria-labelledby="hiw-title">
    <div class="arc-container hiw-inner">
      <div class="section-head">
        <h2 id="hiw-title" class="section-title">How it works</h2>
        <p class="section-lede">Launch your program in six focused steps.</p>
      </div>

      <div class="hiw-layout">
        <ol class="step-list">
          <li
            v-for="(step, index) in steps"
            :key="step.number"
            :data-step="index"
            class="hiw-step-observe"
          >
            <button
              type="button"
              class="step-btn"
              :data-active="activeStep === index || undefined"
              @click="selectStep(index)"
            >
              <span class="step-num tabular">{{ step.number }}</span>
              <span class="step-copy">
                <span class="step-title">{{ step.title }}</span>
                <span class="step-desc">{{ step.description }}</span>
              </span>
            </button>
          </li>
        </ol>

        <div class="video-panel">
          <div class="video-head">
            <div class="progress-bars" aria-hidden="true">
              <span
                v-for="(_, i) in steps"
                :key="i"
                class="bar-track"
                :data-filled="activeStep >= i || undefined"
              ></span>
            </div>

            <div class="step-controls">
              <span class="step-counter tabular">
                Step {{ activeStep + 1 }} of {{ steps.length }}
              </span>
              <button
                type="button"
                class="nav-circle"
                :disabled="activeStep === 0"
                aria-label="Previous step"
                @click="prevStep"
              >
                ‹
              </button>
              <button
                type="button"
                class="nav-circle"
                :disabled="activeStep === steps.length - 1"
                aria-label="Next step"
                @click="nextStep"
              >
                ›
              </button>
            </div>
          </div>

          <div class="video-shell">
            <Transition name="video-fade" mode="out-in">
              <video
                :key="activeStep"
                autoplay
                muted
                loop
                controls
                playsinline
                preload="metadata"
                class="video-el"
              >
                <source :src="steps[activeStep].video + '#t=0.001'" type="video/mp4" />
              </video>
            </Transition>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
  .hiw-section {
    padding-block: clamp(64px, 9vw, 112px);
    border-top: 1px solid var(--border-subtle);
    border-bottom: 1px solid var(--border-subtle);
    background: var(--surface);
  }

  .hiw-inner {
    display: grid;
    gap: var(--space-10);
  }

  .section-head {
    display: grid;
    justify-items: center;
    text-align: center;
    gap: var(--space-3);
    max-width: 600px;
    margin-inline: auto;
  }

  .section-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(var(--text-3xl), 4vw, var(--text-4xl));
    font-weight: 500;
    letter-spacing: var(--tracking-display);
    line-height: var(--leading-display);
    color: var(--foreground);
  }

  .section-lede {
    margin: 0;
    font-size: var(--text-base);
    color: var(--text-secondary);
  }

  .hiw-layout {
    display: grid;
    grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
    gap: var(--space-8);
    align-items: start;
  }

  .step-list {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step-btn {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-4);
    border: 1px solid transparent;
    border-radius: calc(var(--radius-surface) - 8px);
    background: transparent;
    text-align: left;
    cursor: pointer;
    font-family: var(--font-body);
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      border-color var(--duration-fast) var(--ease-standard);
  }

  .step-btn:hover {
    background: var(--background);
  }

  .step-btn[data-active] {
    background: var(--background);
    border-color: var(--border);
  }

  .step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border-radius: 8px;
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 500;
    flex: none;
    transition:
      background-color var(--duration-fast) var(--ease-standard),
      color var(--duration-fast) var(--ease-standard);
  }

  .step-btn[data-active] .step-num {
    background: var(--accent);
    color: var(--accent-foreground);
  }

  .step-copy {
    display: grid;
    gap: var(--space-1);
    min-width: 0;
  }

  .step-title {
    font-size: var(--text-base);
    font-weight: 500;
    color: var(--foreground);
  }

  .step-desc {
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-secondary);
  }

  .video-panel {
    position: sticky;
    top: 88px;
    display: grid;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--border);
    border-radius: var(--radius-surface);
    background: var(--background);
  }

  .video-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-inline: var(--space-1);
  }

  .progress-bars {
    display: flex;
    flex: 1;
    min-width: 120px;
    gap: 6px;
  }

  .bar-track {
    flex: 1;
    height: 3px;
    border-radius: var(--radius-pill);
    background: var(--border);
    transition: background-color var(--duration-spring) var(--ease-spring);
  }

  .bar-track[data-filled] {
    background: var(--accent);
  }

  .step-controls {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .step-counter {
    font-size: var(--text-xs);
    color: var(--text-muted);
    margin-right: var(--space-1);
  }

  .nav-circle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--foreground);
    font-size: var(--text-lg);
    line-height: 1;
    cursor: pointer;
    transition: background-color var(--duration-fast) var(--ease-standard);
  }

  .nav-circle:hover:not(:disabled) {
    background: var(--surface-muted);
  }

  .nav-circle:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .video-shell {
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: calc(var(--radius-surface) - 16px);
    background: var(--floating-ink-bg);
    aspect-ratio: 16 / 9;
  }

  .video-el {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .video-fade-enter-active,
  .video-fade-leave-active {
    transition: opacity 160ms var(--ease-standard);
  }

  .video-fade-enter-from,
  .video-fade-leave-to {
    opacity: 0;
  }

  @media (max-width: 960px) {
    .hiw-layout {
      grid-template-columns: minmax(0, 1fr);
    }

    .video-panel {
      position: static;
      order: -1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .step-btn,
    .step-num,
    .bar-track,
    .nav-circle,
    .video-fade-enter-active,
    .video-fade-leave-active {
      transition: none;
    }
  }
</style>
