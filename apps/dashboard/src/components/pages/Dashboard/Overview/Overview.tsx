"use client"

import Cards from "@/components/ui-custom/Cards/Cards"
import { ChartDailyMetrics } from "@/components/ui-custom/Chart/SalesChart"
import SocialTrafficCharts from "@/components/ui-custom/Chart/DataSourceChart"
import AffiliatesTable from "@/components/pages/Dashboard/Affiliates/Affiliates"
import styles from "@/components/pages/Dashboard/org-dashboard.module.css"
import React from "react"

const Overview = ({ orgId }: { orgId: string }) => {
  return (
    <div className={styles.pageStack}>
      <Cards orgId={orgId} affiliate={false} />
      <div className={styles.chartsGrid}>
        <ChartDailyMetrics orgId={orgId} affiliate={false} />
        <SocialTrafficCharts orgId={orgId} affiliate={false} />
      </div>
      <AffiliatesTable
        affiliate={false}
        orgId={orgId}
        cardTitle="Top Affiliates"
      />
    </div>
  )
}

export default Overview
