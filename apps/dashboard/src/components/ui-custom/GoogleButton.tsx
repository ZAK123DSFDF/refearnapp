"use client"

import type { CSSProperties } from "react"
import { useEffect, useState } from "react"
import { useAtomValue } from "jotai"
import { Button } from "@/components/arc/button/button"
import { googleButtonCustomizationAtom } from "@/store/AuthCustomizationAtom"
import styles from "@/components/Auth/auth.module.css"

type GoogleButtonProps = {
  affiliate: boolean
  orgId: string
  rememberMe?: boolean
  isPreview?: boolean
  page?: "login" | "signup"
  isTeam?: boolean
  disabled?: boolean
  appsumoKey?: string
}

export function GoogleButton({
  affiliate,
  orgId,
  rememberMe = false,
  isPreview,
  page,
  isTeam = false,
  disabled,
  appsumoKey,
}: GoogleButtonProps) {
  const {
    googleButtonTextColor,
    googleButtonBackgroundColor,
    googleIconColor,
  } = useAtomValue(googleButtonCustomizationAtom)
  const [txnId, setTxnId] = useState<string | null>(null)
  const [polarCheckoutId, setPolarCheckoutId] = useState<string | null>(null)

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    setTxnId(urlParams.get("txn"))
    setPolarCheckoutId(urlParams.get("checkout_id"))
  }, [])

  const type = isTeam ? "team" : affiliate ? "affiliate" : "organization"

  const handleClick = () => {
    if (disabled) return
    if (isPreview) {
      window.open("https://www.google.com", "_blank")
    } else {
      window.location.href = `/api/auth/google?type=${type}&orgId=${orgId}&rememberMe=${rememberMe}&page=${page}&txn=${txnId || ""}&checkoutId=${encodeURIComponent(polarCheckoutId || "")}&appsumoKey=${appsumoKey || ""}`
    }
  }

  const buttonStyles: CSSProperties | undefined =
    affiliate && !disabled
      ? {
          backgroundColor: googleButtonBackgroundColor || undefined,
          color: googleButtonTextColor || undefined,
        }
      : undefined

  const customIcon = affiliate && googleIconColor

  return (
    <Button
      type="button"
      variant="secondary"
      onClick={handleClick}
      className={styles.fullButton}
      disabled={disabled}
      style={buttonStyles}
    >
      <svg
        className={styles.googleIcon}
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill={customIcon ? googleIconColor : "#4285F4"}
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill={customIcon ? googleIconColor : "#34A853"}
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill={customIcon ? googleIconColor : "#FBBC05"}
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        />
        <path
          fill={customIcon ? googleIconColor : "#EA4335"}
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        />
      </svg>
      Continue with Google
    </Button>
  )
}
