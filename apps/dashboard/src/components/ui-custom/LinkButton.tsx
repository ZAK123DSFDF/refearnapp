"use client"

import Link from "next/link"
import styles from "@/components/Auth/auth.module.css"

interface LinkButtonProps {
  isPreview: boolean
  label: string
  href?: string
  tabName?: string
  linkTextColor?: string
  className?: string
  setTab?: (tab: string) => void
}

export const LinkButton = ({
  isPreview,
  label,
  href,
  tabName,
  linkTextColor,
  className,
  setTab,
}: LinkButtonProps) => {
  const classes = [styles.textLink, className].filter(Boolean).join(" ")
  const colorStyle = linkTextColor ? { color: linkTextColor } : undefined

  if (isPreview && tabName) {
    return (
      <button
        type="button"
        onClick={() => setTab?.(tabName)}
        className={classes}
        style={colorStyle}
      >
        {label}
      </button>
    )
  }

  return (
    <Link href={href || "#"} className={classes} style={colorStyle}>
      {label}
    </Link>
  )
}
