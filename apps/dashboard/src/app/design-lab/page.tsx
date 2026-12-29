"use client"

import { useState, type FormEvent } from "react"
import { ArrowLeft, ArrowRight, ImageIcon } from "lucide-react"
import { Button } from "@/components/arc/button/button"
import { Checkbox } from "@/components/arc/checkbox/checkbox"
import { Input } from "@/components/arc/input/input"
import SegmentedControl from "@/components/arc/segmented-control/segmented-control"
import styles from "./design-lab.module.css"

type Variation = 1 | 2 | 3
type AuthMode = "login" | "signup"
type CoverMode = "default" | "custom"

const variations: { id: Variation; name: string; note: string }[] = [
  { id: 1, name: "Centered card", note: "Compact, safe for all org themes" },
  { id: 2, name: "Split card", note: "Left cover image slot, right form" },
  { id: 3, name: "Quiet canvas", note: "No outer card border" },
]

const modeOptions = [
  { value: "login", label: "Sign in" },
  { value: "signup", label: "Sign up" },
]

const coverOptions = [
  { value: "default", label: "Default panel" },
  { value: "custom", label: "Custom image" },
]

function GoogleMark() {
  return (
    <svg className={styles.googleIcon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  )
}

function BrandWordmark() {
  return (
    <div className={styles.brand}>
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={styles.brandMark}
      >
        <rect width="24" height="24" rx="7" fill="currentColor" />
        <path
          d="M8.5 16V8h4.2c1.8 0 2.8 1 2.8 2.5 0 1.2-.7 2-1.8 2.3L15.8 16h-2l-1.9-2.9h-1.6V16H8.5zm1.8-4.5h2.2c.8 0 1.2-.4 1.2-1s-.4-1-1.2-1h-2.2v2z"
          fill="var(--background)"
        />
      </svg>
      <span className={styles.brandName}>RefearnApp</span>
    </div>
  )
}

function AuthForm({
  mode,
  onModeChange,
}: {
  mode: AuthMode
  onModeChange: (next: AuthMode) => void
}) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [remember, setRemember] = useState(false)
  const [status, setStatus] = useState<"idle" | "loading" | "sent">("idle")

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setStatus("loading")
    window.setTimeout(() => setStatus("sent"), 700)
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {mode === "signup" && (
        <Input
          label="Full name"
          autoComplete="name"
          placeholder="Jane Doe"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            setStatus("idle")
          }}
        />
      )}

      <Input
        label="Work email"
        type="email"
        autoComplete="email"
        placeholder="jane@company.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value)
          setStatus("idle")
        }}
      />

      <div className={styles.fieldGroup}>
        <Input
          label="Password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          placeholder="Enter your password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setStatus("idle")
          }}
        />
        {mode === "login" && (
          <div className={styles.forgotRow}>
            <a href="#forgot-password" className={styles.textLink}>
              Forgot password?
            </a>
          </div>
        )}
      </div>

      {mode === "signup" && (
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          placeholder="Re-enter your password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value)
            setStatus("idle")
          }}
        />
      )}

      {mode === "login" && (
        <Checkbox
          label="Keep me signed in"
          checked={remember}
          onCheckedChange={(checked) => setRemember(checked === true)}
        />
      )}

      <Button
        type="submit"
        loading={status === "loading"}
        className={styles.fullButton}
      >
        {status === "sent"
          ? mode === "login"
            ? "Check your email"
            : "Account preview sent"
          : mode === "login"
            ? "Sign in"
            : "Create account"}
      </Button>

      <div className={styles.divider}>
        <span className={styles.dividerLine} />
        <span className={styles.dividerLabel}>or</span>
        <span className={styles.dividerLine} />
      </div>

      <Button type="button" variant="secondary" className={styles.fullButton}>
        <GoogleMark />
        Continue with Google
      </Button>

      <p className={styles.switchPrompt}>
        {mode === "login" ? "New to RefearnApp? " : "Already have an account? "}
        <button
          type="button"
          className={styles.inlineLink}
          onClick={() => {
            onModeChange(mode === "login" ? "signup" : "login")
            setStatus("idle")
          }}
        >
          {mode === "login" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </form>
  )
}

function CoverSlot({ coverMode }: { coverMode: CoverMode }) {
  if (coverMode === "custom") {
    return (
      <div className={styles.coverCustom}>
        <div className={styles.coverPlaceholder}>
          <ImageIcon size={24} strokeWidth={1.75} aria-hidden="true" />
          <p className={styles.coverPlaceholderTitle}>Org cover image</p>
          <p className={styles.coverPlaceholderHint}>
            Recommended 1200 x 1440. Shown cleanly inside the card radius when
            uploaded.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.coverDefault}>
      <div className={styles.coverTop}>
        <BrandWordmark />
        <h2 className={styles.coverHeading}>
          Affiliate tracking with clear numbers
        </h2>
        <p className={styles.coverCopy}>
          Track referrals, verify conversions, and schedule payouts from one
          calm workspace.
        </p>
      </div>

      <dl className={styles.sampleSummary} aria-label="Sample program figures">
        <div className={styles.sampleRow}>
          <dt>Partner revenue</dt>
          <dd className={styles.tabular}>$84,210.40</dd>
        </div>
        <div className={styles.sampleRow}>
          <dt>Active partners</dt>
          <dd className={styles.tabular}>1,248</dd>
        </div>
        <div className={styles.sampleRow}>
          <dt>Default commission</dt>
          <dd className={styles.tabular}>20%</dd>
        </div>
      </dl>

      <p className={styles.coverCaption}>Sample data shown for preview.</p>
    </div>
  )
}

function CenteredCard({
  mode,
  onModeChange,
}: {
  mode: AuthMode
  onModeChange: (next: AuthMode) => void
}) {
  return (
    <main className={styles.centeredPage}>
      <div className={styles.centeredColumn}>
        <div className={styles.centeredBrand}>
          <BrandWordmark />
        </div>

        <section className={styles.card} aria-labelledby="auth-heading-1">
          <header className={styles.cardHeader}>
            <h1 id="auth-heading-1" className={styles.titleCompact}>
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className={styles.subtitle}>
              {mode === "login"
                ? "Sign in to manage referrals and payouts."
                : "Enter your details to join the partner workspace."}
            </p>
          </header>

          <AuthForm mode={mode} onModeChange={onModeChange} />
        </section>

        <p className={styles.poweredBy}>Powered by RefearnApp</p>
      </div>
    </main>
  )
}

function SplitCard({
  mode,
  onModeChange,
  coverMode,
}: {
  mode: AuthMode
  onModeChange: (next: AuthMode) => void
  coverMode: CoverMode
}) {
  return (
    <main className={styles.centeredPage}>
      <section className={styles.splitCard} aria-labelledby="auth-heading-2">
        <div className={styles.splitMedia}>
          <CoverSlot coverMode={coverMode} />
        </div>

        <div className={styles.splitFormColumn}>
          <div className={styles.splitFormInner}>
            <div className={styles.mobileBrand}>
              <BrandWordmark />
            </div>

            <header className={styles.splitHeader}>
              <h1 id="auth-heading-2" className={styles.titleDisplay}>
                {mode === "login" ? "Sign in" : "Create account"}
              </h1>
              <p className={styles.subtitle}>
                {mode === "login"
                  ? "Enter your email and password to continue."
                  : "Set up your account to start tracking referrals."}
              </p>
            </header>

            <AuthForm mode={mode} onModeChange={onModeChange} />
          </div>
        </div>
      </section>
    </main>
  )
}

function QuietCanvas({
  mode,
  onModeChange,
}: {
  mode: AuthMode
  onModeChange: (next: AuthMode) => void
}) {
  return (
    <div className={styles.quietShell}>
      <header className={styles.quietHeader}>
        <BrandWordmark />
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onModeChange(mode === "login" ? "signup" : "login")}
        >
          {mode === "login" ? "Sign up" : "Sign in"}
        </Button>
      </header>

      <main className={styles.quietMain}>
        <section
          className={styles.quietColumn}
          aria-labelledby="auth-heading-3"
        >
          <header className={styles.splitHeader}>
            <h1 id="auth-heading-3" className={styles.titleDisplay}>
              {mode === "login" ? "Sign in" : "Create account"}
            </h1>
            <p className={styles.subtitle}>
              {mode === "login"
                ? "Welcome back. Enter your email to open your dashboard."
                : "Everything you need to track referrals in one place."}
            </p>
          </header>

          <AuthForm mode={mode} onModeChange={onModeChange} />
        </section>
      </main>
    </div>
  )
}

export default function DesignLabPage() {
  const [variation, setVariation] = useState<Variation>(2)
  const [mode, setMode] = useState<AuthMode>("login")
  const [coverMode, setCoverMode] = useState<CoverMode>("default")

  const current = variations.find((item) => item.id === variation)!
  const goPrev = () =>
    setVariation((v) => (v === 1 ? 3 : ((v - 1) as Variation)))
  const goNext = () =>
    setVariation((v) => (v === 3 ? 1 : ((v + 1) as Variation)))

  return (
    <div className={styles.labRoot}>
      {variation === 1 && <CenteredCard mode={mode} onModeChange={setMode} />}
      {variation === 2 && (
        <SplitCard mode={mode} onModeChange={setMode} coverMode={coverMode} />
      )}
      {variation === 3 && <QuietCanvas mode={mode} onModeChange={setMode} />}

      <nav className={styles.switcher} aria-label="Design lab controls">
        <div className={styles.switcherInfo}>
          <span className={styles.tabular}>{variation}/3</span>
          <span className={styles.switcherSep} aria-hidden="true" />
          <span className={styles.switcherName}>{current.name}</span>
          <span className={styles.switcherNote}>{current.note}</span>
        </div>

        <div className={styles.switcherControls}>
          {variation === 2 && (
            <SegmentedControl
              label="Left panel preview"
              options={coverOptions}
              value={coverMode}
              onValueChange={(next) => setCoverMode(next as CoverMode)}
            />
          )}

          <SegmentedControl
            label="Form mode"
            options={modeOptions}
            value={mode}
            onValueChange={(next) => setMode(next as AuthMode)}
          />

          <div className={styles.arrowGroup}>
            <Button
              variant="secondary"
              size="sm"
              onClick={goPrev}
              aria-label="Previous layout"
            >
              <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={goNext}
              aria-label="Next layout"
            >
              <ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          </div>
        </div>
      </nav>
    </div>
  )
}
