import { Check, Minus } from "lucide-react"
import { Badge } from "@/components/arc/badge/badge"
import { Button } from "@/components/arc/button/button"
import styles from "./DashboardPricing.module.css"

export function DashboardPricingCard({
  title,
  price,
  features,
  buttonText,
  disabled,
  highlight,
  onClick,
  pendingMessage,
  yearlySavings,
}: {
  title: string
  price: string
  features: string[]
  buttonText: string
  disabled?: boolean
  highlight?: boolean
  onClick?: () => void
  pendingMessage?: string | null
  yearlySavings?: number | null
}) {
  const [amount] = price.split(" ")
  const suffix = price.includes("upgrade")
    ? "upgrade"
    : price.includes("one-time")
      ? "one-time"
      : "/ month"

  return (
    <div className={styles.card} data-highlight={highlight}>
      <div className={styles.head}>
        <h3 className={styles.name}>{title}</h3>
        {highlight && (
          <Badge tone="info" size="sm">
            Most popular
          </Badge>
        )}
      </div>

      <div>
        <div className={styles.price}>
          <span className={styles.amount}>{amount}</span>
          <span className={styles.suffix}>{suffix}</span>
        </div>
        <p className={styles.savings}>
          {yearlySavings ? `Save $${yearlySavings} / year` : ""}
        </p>
      </div>

      <ul className={styles.features}>
        {features.map((f) => {
          const limited =
            title === "Pro" &&
            (f.includes("1 organization") || f.includes("3 team member"))
          const Icon = limited ? Minus : Check
          return (
            <li key={f} className={styles.feature} data-limited={limited}>
              <Icon size={16} aria-hidden="true" />
              <span>{f}</span>
            </li>
          )
        })}
      </ul>

      <div>
        <Button
          type="button"
          variant={highlight ? "primary" : "secondary"}
          className={styles.button}
          disabled={disabled}
          onClick={onClick}
        >
          {buttonText}
        </Button>
        {pendingMessage && <p className={styles.note}>{pendingMessage}</p>}
      </div>
    </div>
  )
}

export function DashboardEnterpriseCard({ features }: { features: string[] }) {
  return (
    <div className={styles.enterprise}>
      <div className={styles.enterpriseBody}>
        <h3 className={styles.name}>Custom solutions</h3>
        <p className={styles.enterpriseText}>
          Need something tailored? We partner with organizations for custom
          integrations, high-volume requirements and specialized infrastructure.
        </p>
        <ul className={styles.enterpriseList}>
          {features.map((f) => (
            <li key={f} className={styles.feature}>
              <Check size={16} aria-hidden="true" />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>
      <a href="/contact" className={styles.contact}>
        Request a custom solution
      </a>
    </div>
  )
}
