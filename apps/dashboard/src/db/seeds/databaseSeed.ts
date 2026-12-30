import { faker } from "@faker-js/faker"
import {
  buildAuthCustomizationSeed,
  buildDashboardCustomizationSeed,
} from "@/util/CustomizationSeed"
import {
  generateAffiliateClickId,
  generateAffiliateCode,
  generateAffiliatePaymentLinkId,
} from "@/util/idGenerators"

const parseDate = (str: string) => {
  const fixed = str.replace(" ", "T").replace(/(\.\d{3})\d+/, "$1") + "Z"
  return new Date(fixed)
}
const dayMs = 24 * 60 * 60 * 1000
const daysFromNow = (days: number) => new Date(Date.now() + days * dayMs)

const withPlusAlias = (email: string) => {
  const [local, domain] = email.split("@")
  return `${local}+self@${domain}`
}

const ORG_ID = "tp7JLBb5"
const PASSWORD_HASH =
  "$2b$10$PnbuKyGgf4XRYCHUr.EDtu6yTaVgGdihZM/u5q54Jryix9xYRG0q2"
const PAYPAL_PERSONAL_EMAILS = Array.from(
  { length: 20 },
  (_, i) => `personal-sb-${i + 1}@test.example.com`
)
const INVOICE_REASONS = ["subscription_create"] as const
const randomInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min

const randomDateIn2026 = () => {
  const month = randomInt(0, 11) // JS months 0–11
  const day = randomInt(1, 28) // safe for all months
  const hour = randomInt(0, 23)
  const minute = randomInt(0, 59)
  const second = randomInt(0, 59)

  return new Date(Date.UTC(2026, month, day, hour, minute, second))
}

export const PROMOTION_METHODS = [
  "social_media",
  "blog_website",
  "email_marketing",
  "paid_ads",
  "content_creation",
  "offline_networking",
  "other",
] as const

export const affiliate_seed = Array.from({ length: 20 }, (_, i) => {
  const isLast = i === 19

  const firstName = isLast
    ? "zekariyas"
    : faker.person.firstName().toLowerCase()
  const lastName = isLast ? "berihun" : faker.person.lastName().toLowerCase()

  const name = isLast ? "zekariyas" : `${firstName} ${lastName}`
  const email = isLast
    ? "zekariyasberihun8@gmail.com"
    : `${firstName}.${lastName}${i}@example.com`

  const methodsCount = randomInt(1, 3)
  const shuffledMethods = [...PROMOTION_METHODS].sort(() => 0.5 - Math.random())
  const promotionMethods = shuffledMethods.slice(0, methodsCount)

  return {
    id: crypto.randomUUID(),
    name,
    email,
    type: "AFFILIATE" as const,
    status: "active" as const,
    promotionMethods,
    promotionDetails: `Promoting primarily via ${promotionMethods.join(", ")} targeting niche B2B SaaS audiences.`,
    websiteUrl: isLast
      ? "https://refearnapp.com"
      : `https://${firstName}marketing.com`,
    socialHandle: `@${firstName}_shares`,
    signupIp: `203.0.113.${10 + i}`,
    onboardingCompleted: true,
    organizationId: ORG_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
})

export const affiliate_link_seed = affiliate_seed.flatMap((affiliate) => {
  const firstDate = randomDateIn2026()
  const secondDate = randomDateIn2026()

  return [
    {
      id: generateAffiliateCode(),
      affiliateId: affiliate.id,
      organizationId: ORG_ID,
      createdAt: firstDate,
      updatedAt: firstDate,
    },
    {
      id: generateAffiliateCode(),
      affiliateId: affiliate.id,
      organizationId: ORG_ID,
      createdAt: secondDate,
      updatedAt: secondDate,
    },
  ]
})

const REFERRER_CHANNELS = [
  "direct",
  "x.com",
  "facebook.com",
  "linkedin.com",
  "instagram.com",
  "reddit.com",
  "github.com",
  "indiehackers.com",
  "producthunt.com",
]

export const affiliate_click_seed = affiliate_link_seed.flatMap((link) => {
  const clicksCount = randomInt(80, 250)

  return Array.from({ length: clicksCount }, () => {
    const date = randomDateIn2026()
    const referrer =
      REFERRER_CHANNELS[randomInt(0, REFERRER_CHANNELS.length - 1)]

    return {
      id: generateAffiliateClickId(),
      affiliateLinkId: link.id,
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36",
      referrer: referrer,
      deviceType: Math.random() > 0.3 ? "desktop" : "mobile",
      browser: Math.random() > 0.2 ? "Chrome" : "Safari",
      os: Math.random() > 0.5 ? "Windows" : "MacOS",
      createdAt: date,
      updatedAt: date,
    }
  })
})

type SeedInvoice = {
  id: string
  paymentProvider: "stripe" | "paddle" | "polar"
  subscriptionId: string | null
  customerId: string
  amount: string
  currency: "USD"
  rawAmount: string
  rawCurrency: string
  commission: string
  paidAmount: string
  unpaidAmount: string
  affiliateLinkId: string
  reason: "subscription_create" | "one_time"
  status: "pending" | "approved" | "flagged" | "rejected" | "paid"
  suspicionScore: number
  suspicionReasons: string[]
  buyerEmail: string | null
  buyerIp: string | null
  holdUntil: Date | null
  refundedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

function makeInvoice({
  linkId,
  provider = "stripe",
  amount,
  paidRatio = 0,
  status = "pending",
  score = 0,
  reasons = [],
  buyerEmail,
  buyerIp,
  holdUntil = null,
  refundedAt = null,
  createdAt = randomDateIn2026(),
}: {
  linkId: string
  provider?: "stripe" | "paddle" | "polar"
  amount: number
  paidRatio?: number
  status?: "pending" | "approved" | "flagged" | "rejected" | "paid"
  score?: number
  reasons?: string[]
  buyerEmail: string | null
  buyerIp: string | null
  holdUntil?: Date | null
  refundedAt?: Date | null
  createdAt?: Date
}): SeedInvoice {
  const commission = Math.round(amount * 0.5 * 100) / 100
  const paidAmount = Math.round(commission * paidRatio * 100) / 100
  const unpaidAmount = Math.round((commission - paidAmount) * 100) / 100

  return {
    id: generateAffiliatePaymentLinkId(),
    paymentProvider: provider,
    subscriptionId:
      Math.random() > 0.5 ? `sub_${crypto.randomUUID().slice(0, 10)}` : null,
    customerId: `cus_${crypto.randomUUID().slice(0, 10)}`,
    amount: amount.toFixed(2),
    currency: "USD",
    rawAmount: amount.toFixed(2),
    rawCurrency: "USD",
    commission: commission.toFixed(2),
    paidAmount: paidAmount.toFixed(2),
    unpaidAmount: unpaidAmount.toFixed(2),
    affiliateLinkId: linkId,
    reason: Math.random() > 0.4 ? "subscription_create" : "one_time",
    status,
    suspicionScore: score,
    suspicionReasons: reasons,
    buyerEmail,
    buyerIp,
    holdUntil,
    refundedAt,
    createdAt,
    updatedAt: createdAt,
  }
}

export const affiliate_invoice_seed: SeedInvoice[] = affiliate_seed.flatMap(
  (aff, index) => {
    const links = affiliate_link_seed.filter((l) => l.affiliateId === aff.id)
    const l1 = links[0].id
    const l2 = links[1]?.id ?? l1
    const cleanEmail = `buyer.${index}@customer.test`
    const cleanIp = `198.51.100.${20 + index}`

    switch (index) {
      // 0: Clean, Low (0/100), Eligible & ABOVE $20 threshold
      case 0:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 120,
            buyerEmail: cleanEmail,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-10),
            createdAt: daysFromNow(-45),
          }),
          makeInvoice({
            linkId: l2,
            provider: "polar",
            amount: 80,
            paidRatio: 1,
            status: "paid",
            buyerEmail: `buyer.${index}.b@customer.test`,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-30),
            createdAt: daysFromNow(-60),
          }),
        ]

      // 1: Clean, Low (0/100), HELD (inside cooldown period)
      case 1:
        return [
          makeInvoice({
            linkId: l1,
            provider: "paddle",
            amount: 100,
            buyerEmail: cleanEmail,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(25),
            createdAt: daysFromNow(-5),
          }),
        ]

      // 2: Medium Risk (40/100) — IP match only
      case 2:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 90,
            score: 40,
            reasons: ["ip_match"],
            status: "pending",
            buyerEmail: cleanEmail,
            buyerIp: aff.signupIp,
            holdUntil: daysFromNow(-5),
            createdAt: daysFromNow(-35),
          }),
          makeInvoice({
            linkId: l2,
            provider: "stripe",
            amount: 60,
            buyerEmail: `buyer.${index}.clean@customer.test`,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-12),
            createdAt: daysFromNow(-42),
          }),
        ]

      // 3: Medium Risk (50/100) — High checkout velocity
      case 3:
        return [
          makeInvoice({
            linkId: l1,
            provider: "polar",
            amount: 100,
            score: 50,
            reasons: ["high_velocity"],
            status: "pending",
            buyerEmail: cleanEmail,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(10),
            createdAt: daysFromNow(-20),
          }),
        ]

      // 4: High Risk (80/100) — Flagged self-referral email (+alias normalized)
      case 4:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 140,
            score: 80,
            reasons: ["self_referral_email"],
            status: "flagged",
            buyerEmail: withPlusAlias(aff.email),
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-2),
            createdAt: daysFromNow(-32),
          }),
        ]

      // 5: High Risk (90/100) — Flagged IP match + high velocity
      case 5:
        return [
          makeInvoice({
            linkId: l1,
            provider: "paddle",
            amount: 160,
            score: 90,
            reasons: ["ip_match", "high_velocity"],
            status: "flagged",
            buyerEmail: cleanEmail,
            buyerIp: aff.signupIp,
            holdUntil: daysFromNow(15),
            createdAt: daysFromNow(-15),
          }),
        ]

      // 6: Critical (100/100 capped) — All 3 checks + 1 clean eligible invoice
      case 6:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 200,
            score: 100,
            reasons: ["self_referral_email", "high_velocity", "ip_match"],
            status: "flagged",
            buyerEmail: aff.email,
            buyerIp: aff.signupIp,
            holdUntil: daysFromNow(-3),
            createdAt: daysFromNow(-33),
          }),
          makeInvoice({
            linkId: l2,
            provider: "polar",
            amount: 100,
            buyerEmail: `buyer.${index}.legit@customer.test`,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-10),
            createdAt: daysFromNow(-40),
          }),
        ]

      // 7: Previously flagged (80/100), manually APPROVED (now eligible)
      case 7:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 110,
            score: 80,
            reasons: ["self_referral_email"],
            status: "approved",
            buyerEmail: aff.email,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-5),
            createdAt: daysFromNow(-35),
          }),
        ]

      // 8: Previously flagged (80/100), manually REJECTED (excluded from payout)
      case 8:
        return [
          makeInvoice({
            linkId: l1,
            provider: "paddle",
            amount: 120,
            score: 80,
            reasons: ["self_referral_email"],
            status: "rejected",
            buyerEmail: withPlusAlias(aff.email),
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-5),
            createdAt: daysFromNow(-35),
          }),
        ]

      // 9: Clean, Low (0/100), Eligible BUT BELOW $20 threshold ($8 commission)
      case 9:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 16,
            buyerEmail: cleanEmail,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(-10),
            createdAt: daysFromNow(-40),
          }),
        ]

      // 19 (zekariyasberihun8@gmail.com): Mix of clean, held, refunded, and medium/flagged for inspection
      case 19:
        return [
          makeInvoice({
            linkId: l1,
            provider: "stripe",
            amount: 150,
            buyerEmail: "alice.customer@example.com",
            buyerIp: "198.51.100.99",
            holdUntil: daysFromNow(-15),
            createdAt: daysFromNow(-45),
          }),
          makeInvoice({
            linkId: l2,
            provider: "polar",
            amount: 80,
            score: 40,
            reasons: ["ip_match"],
            status: "pending",
            buyerEmail: "bob.customer@example.com",
            buyerIp: aff.signupIp,
            holdUntil: daysFromNow(20),
            createdAt: daysFromNow(-10),
          }),
          makeInvoice({
            linkId: l1,
            provider: "paddle",
            amount: 60,
            score: 80,
            reasons: ["self_referral_email"],
            status: "flagged",
            buyerEmail: withPlusAlias(aff.email),
            buyerIp: "198.51.100.200",
            holdUntil: daysFromNow(-4),
            createdAt: daysFromNow(-34),
          }),
          makeInvoice({
            linkId: l2,
            provider: "stripe",
            amount: 50,
            refundedAt: daysFromNow(-2),
            status: "pending",
            buyerEmail: "refunded.buyer@example.com",
            buyerIp: "198.51.100.201",
            holdUntil: daysFromNow(-10),
            createdAt: daysFromNow(-40),
          }),
        ]

      // 10..18: Varied realistic background rows across Low / Medium / High / Paid
      default: {
        const providers = ["stripe", "paddle", "polar"] as const
        const provider = providers[index % providers.length]
        const roll = index % 4

        if (roll === 0) {
          return [
            makeInvoice({
              linkId: l1,
              provider,
              amount: randomInt(40, 120),
              paidRatio: 1,
              status: "paid",
              buyerEmail: cleanEmail,
              buyerIp: cleanIp,
              holdUntil: daysFromNow(-20),
              createdAt: daysFromNow(-50),
            }),
          ]
        }
        if (roll === 1) {
          return [
            makeInvoice({
              linkId: l1,
              provider,
              amount: randomInt(60, 140),
              score: 40,
              reasons: ["ip_match"],
              status: "pending",
              buyerEmail: cleanEmail,
              buyerIp: aff.signupIp,
              holdUntil: daysFromNow(-5),
              createdAt: daysFromNow(-35),
            }),
          ]
        }
        if (roll === 2) {
          return [
            makeInvoice({
              linkId: l1,
              provider,
              amount: randomInt(70, 150),
              score: 90,
              reasons: ["ip_match", "high_velocity"],
              status: "flagged",
              buyerEmail: cleanEmail,
              buyerIp: aff.signupIp,
              holdUntil: daysFromNow(12),
              createdAt: daysFromNow(-18),
            }),
          ]
        }
        return [
          makeInvoice({
            linkId: l1,
            provider,
            amount: randomInt(50, 120),
            buyerEmail: cleanEmail,
            buyerIp: cleanIp,
            holdUntil: daysFromNow(18),
            createdAt: daysFromNow(-12),
          }),
        ]
      }
    }
  }
)

export const organization_seed = [
  {
    id: "tp7JLBb5",
    name: "Acme Inc",
    websiteUrl: "simulator.test",
    userId: "29022934-eb52-49af-aca4-b6ed553c89dd",
    logoUrl: null,
    referralParam: "ref" as const,
    cookieLifetimeValue: 30,
    cookieLifetimeUnit: "day" as const,
    commissionType: "PERCENTAGE" as const,
    commissionValue: "50.00",
    commissionDurationValue: 30,
    commissionDurationUnit: "day" as const,
    currency: "USD" as const,
    minimumPayoutThreshold: "20.00",
    holdPeriodDays: 30,
    enabledPayoutProviders: ["tremendous"] as ("tremendous" | "paypal")[],
    tremendousFeeMode: "sender_pays" as const,
    createdAt: parseDate("2025-07-16 11:44:07.514288"),
    updatedAt: parseDate("2025-07-16 11:44:07.514288"),
    attributionModel: "LAST_CLICK" as const,
  },
]

export const websiteDomain_seed = [
  {
    id: "4G7kH2B",
    orgId: "tp7JLBb5",
    domainName: "xmm.refearnapp.com",
    type: "DEFAULT" as const,
    isActive: true,
    isRedirect: false,
    isPrimary: true,
    isVerified: true,
    dnsStatus: "Verified" as const,
    createdAt: parseDate("2025-10-14 04:00:00"),
    updatedAt: parseDate("2025-10-14 04:00:00"),
  },
]

export const organization_auth_customization_seed = [
  buildAuthCustomizationSeed({
    id: "tp7JLBb5",
    auth: {
      useNotesCustomization: {
        customNotesLogin:
          '<p style="text-align: center;"><span style="color: rgb(13, 227, 17);">This is The Login Page</span></p>',
        customNotesSignup:
          '<p style="text-align: center;"><span style="color: rgb(61, 22, 202);">This is the Signup Page</span></p>',
      },
    },
    createdAt: parseDate("2025-08-12 10:53:45.821"),
    updatedAt: parseDate("2025-08-12 22:15:36.47"),
  }),
]

export const promotion_codes_seed = affiliate_seed.flatMap((affiliate, idx) => {
  const count = idx === 0 ? 25 : 2
  return Array.from({ length: count }, (_, i) => ({
    id: crypto.randomUUID(),
    code: `PROMO_${i}_${affiliate.name.replace(/\s+/g, "_").toUpperCase()}`,
    externalId: `ext_${crypto.randomUUID().slice(0, 8)}_${i}`,
    provider: "paddle" as const,
    isActive: true,
    discountType: "PERCENTAGE" as const,
    discountValue: "10.00",
    commissionType: "PERCENTAGE" as const,
    commissionValue: "20.00",
    commissionDurationValue: 1,
    commissionDurationUnit: "month" as const,
    affiliateId: affiliate.id,
    organizationId: ORG_ID,
    isSeenByAffiliate: i > 5,
    createdAt: randomDateIn2026(),
    updatedAt: new Date(),
  }))
})

export const referrals_seed = affiliate_seed.flatMap((affiliate, idx) => {
  const promo = promotion_codes_seed.find((p) => p.affiliateId === affiliate.id)
  const links = affiliate_link_seed.filter(
    (l) => l.affiliateId === affiliate.id
  )
  const totalClicksForAffiliate = affiliate_click_seed.filter((c) =>
    links.some((l) => l.id === c.affiliateLinkId)
  )
  const conversionRate = randomInt(5, 15) / 100
  const maxSignups = Math.max(
    1,
    Math.floor(totalClicksForAffiliate.length * conversionRate)
  )
  const count = idx === 0 ? Math.min(60, maxSignups) : Math.min(5, maxSignups)

  return Array.from({ length: count }, (_, i) => {
    const isConverted = i % 3 === 0
    const matchingClick =
      totalClicksForAffiliate[i % totalClicksForAffiliate.length]
    const signedAt = matchingClick
      ? matchingClick.createdAt
      : randomDateIn2026()
    const linkId = matchingClick
      ? matchingClick.affiliateLinkId
      : links[0]?.id || null

    const safeAffiliateName = affiliate.name.replace(/\s+/g, "_")

    return {
      id: crypto.randomUUID(),
      affiliateId: affiliate.id,
      organizationId: ORG_ID,
      signupEmail: `user_${i}_${safeAffiliateName}@example.com`,
      promotionCodeId: i % 2 === 0 ? promo?.id : null,
      affiliateLinkId: i % 2 !== 0 ? linkId : null,
      signedAt: signedAt,
      convertedAt: isConverted
        ? new Date(signedAt.getTime() + randomInt(1, 4) * 86400000)
        : null,
      totalRevenue: isConverted ? "150.00" : "0.00",
      commissionEarned: isConverted ? "30.00" : "0.00",
      isSeenByAffiliate: i >= 10,
      createdAt: signedAt,
      updatedAt: signedAt,
    }
  })
})

export const organization_dashboard_customization_seed = [
  buildDashboardCustomizationSeed({
    id: "tp7JLBb5",
    dashboard: {
      useDashboardCardCustomization: {
        dashboardCardShadowThickness: "sm",
        dashboardCardBorder: true,
        dashboardCardShadow: true,
      },
      useKpiCardCustomization: {
        cardShadowThickness: "sm",
        cardShadow: true,
        cardBorder: true,
      },
    },
    createdAt: parseDate("2025-08-12 10:53:45.24"),
    updatedAt: parseDate("2025-08-12 20:11:21.372"),
  }),
]

export const user_seed = [
  {
    id: "29022934-eb52-49af-aca4-b6ed553c89dd",
    name: "Acme Admin",
    email: "admin@acmeinc.com", // Updated admin user identity
    role: "OWNER" as const,
    type: "ORGANIZATION" as const,
    createdAt: parseDate("2025-07-16 11:43:21.288497"),
    updatedAt: parseDate("2025-07-16 11:43:21.288497"),
  },
]

export const account_seed = [
  {
    id: "f1a2b3c4-d5e6-7f89-0123-456789abcdef",
    userId: "29022934-eb52-49af-aca4-b6ed553c89dd",
    provider: "credentials" as const,
    providerAccountId: "admin@acmeinc.com", // Linked to the clean admin credentials profile
    password: "$2b$10$StHXjJi6UvIye0GVPmDp4uRXnjAuBAuqNZhnzTLb24U0.l98LjH3C",
    emailVerified: parseDate("2025-07-16 11:43:21.288497"),
    createdAt: parseDate("2025-07-16 11:43:21.288497"),
    updatedAt: parseDate("2025-07-16 11:43:21.288497"),
  },
]

export const affiliate_account_seed = affiliate_seed.map((affiliate) => ({
  id: crypto.randomUUID(),
  affiliateId: affiliate.id,
  provider: "credentials" as const,
  providerAccountId: affiliate.email,
  password: PASSWORD_HASH,
  emailVerified: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
}))

export const affiliate_payout_method_seed = affiliate_seed.flatMap(
  (affiliate, index) => {
    const methods: {
      id: string
      affiliateId: string
      provider: "tremendous" | "paypal"
      accountIdentifier: string
      isDefault: boolean
      createdAt: Date
      updatedAt: Date
    }[] = []

    const hasTremendous = index <= 13 || index === 19
    const hasPaypal = [0, 2, 7, 10, 11, 12, 13, 14, 15, 16, 19].includes(index)

    if (hasTremendous) {
      methods.push({
        id: crypto.randomUUID(),
        affiliateId: affiliate.id,
        provider: "tremendous",
        // Uses @refearnapp.com domain so every row delivers in Tremendous Testflight sandbox
        accountIdentifier:
          index === 19
            ? "support@refearnapp.com"
            : `support+aff${index}@refearnapp.com`,
        isDefault: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    }

    if (hasPaypal) {
      methods.push({
        id: crypto.randomUUID(),
        affiliateId: affiliate.id,
        provider: "paypal",
        accountIdentifier:
          PAYPAL_PERSONAL_EMAILS[index % PAYPAL_PERSONAL_EMAILS.length],
        isDefault: !hasTremendous,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    }

    return methods
  }
)

export const team_seed = Array.from({ length: 20 }, (_, i) => {
  const firstName = faker.person.firstName().toLowerCase()
  const lastName = faker.person.lastName().toLowerCase()

  return {
    id: crypto.randomUUID(),
    name: `${firstName} ${lastName}`,
    email: `${firstName}.${lastName}@acmeinc.com`,
    role: "TEAM" as const,
    type: "ORGANIZATION" as const,
    organizationId: ORG_ID,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  }
})

export const team_account_seed = team_seed.map((team) => ({
  id: crypto.randomUUID(),
  teamId: team.id,
  provider: "credentials" as const,
  providerAccountId: team.email,
  password: PASSWORD_HASH,
  emailVerified: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
}))

export const purchase_seed = [
  {
    id: "pur_ultimate_lifetime",
    userId: "29022934-eb52-49af-aca4-b6ed553c89dd",
    tier: "ULTIMATE" as const,
    price: "29900",
    currency: "USD",
    priceId: "ultimate_lifetime",
    isActive: true,
    reason: "CONVERT_TO_ONE_TIME" as const,
    createdAt: parseDate("2025-07-16 11:44:00.000"),
  },
]
