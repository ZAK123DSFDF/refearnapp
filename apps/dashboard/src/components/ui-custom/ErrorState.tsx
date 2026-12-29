"use client"

import React from "react"
import { useAtomValue } from "jotai"
import {
  buttonCustomizationAtom,
  themeCustomizationAtom,
} from "@/store/AuthCustomizationAtom"
import { Button } from "@/components/arc/button/button"
import { Alert } from "@/components/arc/alert/alert"
import { ButtonCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ButtonCustomizationOptions"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import styles from "@/components/Auth/auth.module.css"

interface ErrorStateProps {
  message?: string
  onRetry?: () => void
  affiliate?: boolean
  isPreview?: boolean
  withoutBackground?: boolean
}

const ErrorState: React.FC<ErrorStateProps> = ({
  message = "Something went wrong. Please try again.",
  onRetry,
  affiliate = false,
  isPreview = false,
  withoutBackground = false,
}) => {
  const { buttonBackgroundColor, buttonTextColor } = useAtomValue(
    buttonCustomizationAtom
  )
  const theme = useAtomValue(themeCustomizationAtom)

  const iconColor = affiliate ? theme.splashErrorIconColor : undefined
  const textColor = affiliate ? theme.splashErrorTextColor : undefined
  const backgroundColor = affiliate ? theme.backgroundColor : undefined

  return (
    <main
      className={styles.statePage}
      style={{
        backgroundColor: withoutBackground
          ? undefined
          : backgroundColor || undefined,
      }}
    >
      <div className={styles.stateStack}>
        <div
          className={styles.stateSkeleton}
          style={{
            ...(iconColor ? { "--danger": iconColor } : {}),
            ...(textColor ? { "--text-secondary": textColor } : {}),
          } as React.CSSProperties}
        >
          <Alert tone="danger" title="Could not load page">
            {message}
          </Alert>
        </div>

        {isPreview && (
          <div className={styles.inlineControl}>
            <ThemeCustomizationOptions
              name="splashErrorIconColor"
              buttonSize="w-6 h-6"
            />
            <ThemeCustomizationOptions
              name="splashErrorTextColor"
              buttonSize="w-6 h-6"
            />
          </div>
        )}

        {(onRetry || isPreview) && (
          <div className={styles.inlineControl}>
            {onRetry && (
              <Button
                variant="secondary"
                onClick={onRetry}
                style={{
                  backgroundColor:
                    (affiliate && buttonBackgroundColor) || undefined,
                  color: (affiliate && buttonTextColor) || undefined,
                  borderColor:
                    (affiliate && buttonBackgroundColor) || undefined,
                }}
              >
                Try again
              </Button>
            )}

            {isPreview && (
              <ButtonCustomizationOptions onlyShowEnabled size="w-6 h-6" />
            )}
          </div>
        )}
      </div>

      {isPreview && !withoutBackground && (
        <div className={styles.previewPageBg}>
          <ThemeCustomizationOptions name="backgroundColor" showLabel={false} />
        </div>
      )}
    </main>
  )
}

export default ErrorState
