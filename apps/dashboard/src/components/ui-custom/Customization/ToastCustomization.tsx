"use client"

import React from "react"
import { ToastPreview } from "@/components/ui-custom/ToastPreview"
import { ToastCustomizationOptions } from "@/components/ui-custom/Customization/DashboardCustomization/ToastCustomizationOptions"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

export const ToastCustomization = () => {
  return (
    <section className={orgStyles.card}>
      <div className={orgStyles.cardHeaderCopy}>
        <h2 className={orgStyles.cardTitle}>Toast notifications</h2>
        <p className={orgStyles.cardMeta}>
          Customize success and error notification colors for your affiliate
          portal.
        </p>
      </div>

      <div className={styles.threeCol}>
        <ToastCustomizationOptions name="toastTitleColor" />
        <ToastCustomizationOptions name="toastDescriptionColor" />
        <ToastCustomizationOptions name="toastBackgroundColor" />
        <ToastCustomizationOptions name="toastErrorTitleColor" />
        <ToastCustomizationOptions name="toastErrorDescriptionColor" />
        <ToastCustomizationOptions name="toastErrorBackgroundColor" />
      </div>

      <div className={styles.toastPreviewGrid}>
        <ToastPreview
          type="success"
          title="Signed in"
          description="You signed in to your affiliate account."
        />
        <ToastPreview
          type="error"
          title="Sign in failed"
          description="The password you entered is incorrect."
        />
      </div>
    </section>
  )
}
