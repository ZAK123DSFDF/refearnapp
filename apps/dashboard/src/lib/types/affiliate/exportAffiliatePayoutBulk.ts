import { OrderDir } from "@/lib/types/analytics/orderTypes"
import { PayoutSortKeys } from "@/lib/types/organization/PayoutSortKeys"
import type { PayoutProvider } from "@/db/schema"

export interface ExportAffiliatePayoutsBulk {
  orgId: string
  months: { year: number; month: number }[]
  orderBy?: PayoutSortKeys
  orderDir?: OrderDir
  email?: string
  provider?: PayoutProvider
}
