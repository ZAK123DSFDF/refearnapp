"use client"

import React, { useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import StripeIntegration from "@/components/pages/Dashboard/Integration/StripeIntegration"
import PaddleIntegration from "@/components/pages/Dashboard/Integration/PaddleIntegration"
import PolarIntegration from "@/components/pages/Dashboard/Integration/PolarIntegration"
import TremendousIntegration from "@/components/pages/Dashboard/Integration/TremendousIntegration"
import PaypalIntegration from "@/components/pages/Dashboard/Integration/PaypalIntegration"
import { useVerifyTeamSession } from "@/hooks/useVerifyTeamSession"

const IntegrationClientPage = ({
  orgId,
  isTeam = false,
}: {
  orgId: string
  isTeam?: boolean
}) => {
  const [activeTab, setActiveTab] = useState("stripe")
  useVerifyTeamSession(orgId, isTeam)

  const tabCardClass = (tab: string) =>
    `bg-white border rounded-lg p-5 flex items-center justify-center w-48 h-16 transition-all duration-200 ${
      activeTab === tab ? "border-blue-500 scale-[1.06]" : "border-gray-300"
    }`

  const tabCardStyle = (tab: string) =>
    activeTab === tab ? { backgroundColor: "#E3F2FD" } : {}

  return (
    <div className="p-8 flex justify-start">
      <Tabs
        defaultValue="stripe"
        value={activeTab}
        onValueChange={setActiveTab}
        className="w-full"
      >
        <TabsList className="flex flex-col xl:flex-row xl:items-end gap-6 mb-10 bg-slate-300 py-8 px-8 rounded-2xl h-auto w-full justify-start">
          {/* Payment Tracking */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 text-left px-1">
              Payment Tracking
            </p>
            <div className="flex flex-wrap gap-4">
              <TabsTrigger value="stripe" className="rounded-lg transition p-0">
                <div
                  className={tabCardClass("stripe")}
                  style={tabCardStyle("stripe")}
                >
                  <img
                    src="/stripe-logo.svg"
                    alt="Stripe"
                    width={95}
                    height={95}
                    className="object-contain"
                  />
                </div>
              </TabsTrigger>

              <TabsTrigger value="paddle" className="rounded-lg transition p-0">
                <div
                  className={tabCardClass("paddle")}
                  style={tabCardStyle("paddle")}
                >
                  <img
                    src="/paddle-logo.svg"
                    alt="Paddle"
                    width={95}
                    height={95}
                    className="object-contain"
                  />
                </div>
              </TabsTrigger>

              <TabsTrigger value="polar" className="rounded-lg transition p-0">
                <div
                  className={tabCardClass("polar")}
                  style={tabCardStyle("polar")}
                >
                  <img
                    src="/polar-logo.png"
                    alt="Polar"
                    className="h-6 w-auto max-w-full object-contain"
                  />
                </div>
              </TabsTrigger>
            </div>
          </div>

          {/* Divider */}
          <div className="hidden xl:block h-16 w-px bg-slate-400/60 shrink-0" />
          <div className="block xl:hidden h-px w-full bg-slate-400/60" />

          {/* Payout Providers */}
          <div className="space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 text-left px-1">
              Payouts
            </p>
            <div className="flex flex-wrap gap-4">
              <TabsTrigger
                value="tremendous"
                className="rounded-lg transition p-0"
              >
                <div
                  className={tabCardClass("tremendous")}
                  style={tabCardStyle("tremendous")}
                >
                  <img
                    src="/Tremendous_Logo.svg"
                    alt="Tremendous"
                    className="h-6 w-auto max-w-full object-contain"
                  />
                </div>
              </TabsTrigger>

              <TabsTrigger value="paypal" className="rounded-lg transition p-0">
                <div
                  className={tabCardClass("paypal")}
                  style={tabCardStyle("paypal")}
                >
                  <img
                    src="/PayPal_Logo.svg"
                    alt="PayPal"
                    className="h-6 w-auto max-w-full object-contain"
                  />
                </div>
              </TabsTrigger>
            </div>
          </div>
        </TabsList>

        <div className="flex justify-start">
          <TabsContent value="stripe" className="w-full">
            <StripeIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="paddle" className="w-full">
            <PaddleIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="polar" className="w-full">
            <PolarIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="tremendous" className="w-full">
            <TremendousIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
          <TabsContent value="paypal" className="w-full">
            <PaypalIntegration orgId={orgId} isTeam={isTeam} />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  )
}

export default IntegrationClientPage
