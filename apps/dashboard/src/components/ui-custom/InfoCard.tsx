import { ReactNode } from "react"
import { Alert } from "@/components/arc/alert/alert"

type InfoCardProps = {
  title?: string
  children: ReactNode
  icon?: ReactNode
  variant?: "info" | "warning" | "success"
  className?: string
}

export function InfoCard({
  title = "Notice",
  children,
  variant = "info",
  className,
}: InfoCardProps) {
  return (
    <Alert tone={variant} title={title} className={className}>
      {children}
    </Alert>
  )
}
