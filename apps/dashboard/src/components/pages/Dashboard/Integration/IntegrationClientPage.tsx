"use client"

import React, { useState } from "react"
import { Tabs, TabsContent } from "@/components/arc/tabs/tabs"
import StripeIntegration from "@/components/pages/Dashboard/Integration/StripeIntegration"
import PaddleIntegration from "@/components/pages/Dashboard/Integration/PaddleIntegration"
import PolarIntegration from "@/components/pages/Dashboard/Integration/PolarIntegration"
import TremendousIntegration from "@/components/pages/Dashboard/Integration/TremendousIntegration"
import PaypalIntegration from "@/components/pages/Dashboard/Integration/PaypalIntegration"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"
import orgStyles from "@/components/pages/Dashboard/org-dashboard.module.css"
import styles from "@/components/ui-custom/ui-chunk3.module.css"

const IntegrationClientPage = ({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) => {
  const [activeTab, setActiveTab] = useState("stripe")
  useVerifyTeamSession(orgId, isTeam)

  return (
    <div className={orgStyles.pageStack}>
      <header className={orgStyles.headerRow}>
        <div className={orgStyles.headerCopy}>
          <h1 className={orgStyles.pageTitle}>Integrations</h1>
          <p className={orgStyles.pageSubtitle}>
            Connect payment and payout providers to track sales and settle
            commissions.
          </p>
        </div>
      </header>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className={styles.providerPicker}>
          <div className={styles.providerGroup}>
            <p className={styles.providerGroupLabel}>Payment tracking</p>
            <div className={styles.providerLogoGrid}>
              <button
                type="button"
                className={styles.providerLogoBtn}
                aria-pressed={activeTab === "stripe"}
                onClick={() => setActiveTab("stripe")}
              >
                <img
                  src="/stripe-logo.svg"
                  alt="Stripe"
                  className={styles.providerLogoImg}
                />
              </button>
              <button
                type="button"
                className={styles.providerLogoBtn}
                aria-pressed={activeTab === "paddle"}
                onClick={() => setActiveTab("paddle")}
              >
                <img
                  src="/paddle-logo.svg"
                  alt="Paddle"
                  className={styles.providerLogoImg}
                />
              </button>
              <button
                type="button"
                className={styles.providerLogoBtn}
                aria-pressed={activeTab === "polar"}
                onClick={() => setActiveTab("polar")}
              >
                <img
                  src="/polar-logo.png"
                  alt="Polar"
                  className={styles.providerLogoImg}
                />
              </button>
            </div>
          </div>

          <div className={styles.providerGroup}>
            <p className={styles.providerGroupLabel}>Payouts</p>
            <div className={styles.providerLogoGrid}>
              <button
                type="button"
                className={styles.providerLogoBtn}
                aria-pressed={activeTab === "tremendous"}
                onClick={() => setActiveTab("tremendous")}
              >
                <img
                  src="/Tremendous_Logo.svg"
                  alt="Tremendous"
                  className={styles.providerLogoImg}
                />
              </button>
              <button
                type="button"
                className={styles.providerLogoBtn}
                aria-pressed={activeTab === "paypal"}
                onClick={() => setActiveTab("paypal")}
              >
                <img
                  src="/PayPal_Logo.svg"
                  alt="PayPal"
                  className={styles.providerLogoImg}
                />
              </button>
            </div>
          </div>
        </div>

        <div style={{ marginTop: "var(--space-5)" }}>
          <TabsContent value="stripe">
            <StripeIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="paddle">
            <PaddleIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="polar">
            <PolarIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="tremendous">
            <TremendousIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="paypal">
            <PaypalIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}

export default IntegrationClientPage
