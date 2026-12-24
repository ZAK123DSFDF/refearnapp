import type { PayoutProvider } from "@/db/schema"

interface BaseData {
  id: string
  name: string
  email: string
  image?: string | null
  canChangeEmail?: boolean
  canChangePassword?: boolean
}

export interface AffiliateData extends BaseData {
  paypalEmail: string | null
  tremendousEmail: string | null
  enabledPayoutProviders: PayoutProvider[]
}

export type OrganizationData = BaseData
export type TeamData = BaseData

export interface ProfileProps {
  AffiliateData?: AffiliateData
  UserData?: OrganizationData
  TeamData?: TeamData
  isTeam?: boolean
  isPreview?: boolean
  affiliate: boolean
  orgId: string
}
