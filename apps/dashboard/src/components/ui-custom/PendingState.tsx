"use client"

import React from "react"
import { useAtomValue } from "jotai"
import { themeCustomizationAtom } from "@/store/AuthCustomizationAtom"
import { ThemeCustomizationOptions } from "@/components/ui-custom/Customization/AuthCustomization/ThemeCustomizationOptions"
import { Skeleton } from "@/components/arc/skeleton/skeleton"
import styles from "@/components/Auth/auth.module.css"

type PendingStateProps = {
  withoutBackground?: boolean
  message?: string
  affiliate: boolean
  isPreview?: boolean
}

const PendingState = ({
  withoutBackground,
  message = "Loading...",
  affiliate = false,
  isPreview = false,
}: PendingStateProps) => {
  const theme = useAtomValue(themeCustomizationAtom)

  const backgroundColor = affiliate ? theme.backgroundColor : undefined
  const textColor = affiliate ? theme.splashLoadingTextColor : undefined

  return (
    <main
      className={styles.statePage}
      style={{
        backgroundColor: withoutBackground
          ? undefined
          : backgroundColor || undefined,
      }}
      aria-busy="true"
    >
      <div className={styles.stateStack}>
        <div className={styles.stateSkeleton}>
          <Skeleton lines={3} label={message} />
        </div>

        <div className={styles.inlineControl}>
          <p
            className={styles.stateText}
            role="status"
            style={textColor ? { color: textColor } : undefined}
          >
            {message}
          </p>
          {isPreview && (
            <>
              <ThemeCustomizationOptions
                name="splashLoadingColor"
                buttonSize="w-6 h-6"
              />
              <ThemeCustomizationOptions
                name="splashLoadingTextColor"
                buttonSize="w-6 h-6"
              />
            </>
          )}
        </div>
      </div>

      {isPreview && !withoutBackground && (
        <div className={styles.previewPageBg}>
          <ThemeCustomizationOptions name="backgroundColor" showLabel={false} />
        </div>
      )}
    </main>
  )
}

export default PendingState
