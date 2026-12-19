export const FRAUD_WEIGHTS = {
  self_referral_email: 80,
  high_velocity: 50,
  ip_match: 40,
} as const

export const FRAUD_CHECK_LABELS: Record<keyof typeof FRAUD_WEIGHTS, string> = {
  self_referral_email: "Self-Referral Email Match",
  high_velocity: "High Checkout Velocity",
  ip_match: "IP Address Match",
}

export const FRAUD_FLAG_THRESHOLD = 70
export const FRAUD_MEDIUM_THRESHOLD = 30

// Checkout velocity limits within window
export const VELOCITY_WINDOW_SECONDS = 10 * 60 // 10 minutes
export const VELOCITY_LIMITS = {
  ip: 5,
  email: 3,
  affiliate: 15,
} as const
