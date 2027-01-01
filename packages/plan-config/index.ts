export type PlanFeature = {
  name: string;
  pro: boolean;
  ultimate: boolean;
  limitedOnPro?: boolean;
};

export const commonFeatures: PlanFeature[] = [
  { name: "Unlimited affiliate signups", pro: true, ultimate: true },
  { name: "Unlimited revenue from affiliates", pro: true, ultimate: true },
  {
    name: "Integrate with Stripe, Paddle, and Polar",
    pro: true,
    ultimate: true,
  },
  {
    name: "Automated payouts (Tremendous and PayPal)",
    pro: true,
    ultimate: true,
  },
  {
    name: "Fraud checks and payout hold periods",
    pro: true,
    ultimate: true,
  },
  {
    name: "One-click migration (Rewardful, Tolt, FirstPromoter)",
    pro: true,
    ultimate: true,
  },
  { name: "Custom domain and branded short links", pro: true, ultimate: true },
  { name: "Affiliate portal customization", pro: true, ultimate: true },
  {
    name: "First-click and last-click cookie attribution",
    pro: true,
    ultimate: true,
  },
  {
    name: "Set how long affiliates earn commissions",
    pro: true,
    ultimate: true,
  },
  { name: "Coupon code tracking", pro: true, ultimate: true },
  { name: "Advanced analytics and reports", pro: true, ultimate: true },
  { name: "Two-sided incentives", pro: true, ultimate: true },
];

export const cloudFeatures: PlanFeature[] = [
  { name: "1 organization", pro: true, ultimate: false, limitedOnPro: true },
  { name: "Unlimited organizations", pro: false, ultimate: true },
  {
    name: "Up to 3 team member invitations",
    pro: true,
    ultimate: false,
    limitedOnPro: true,
  },
  { name: "Unlimited team member invitations", pro: false, ultimate: true },
  { name: "Private Discord Pro support", pro: true, ultimate: false },
  { name: "Private Discord Ultimate VIP access", pro: false, ultimate: true },
];

export const featuresList: PlanFeature[] = [
  ...commonFeatures,
  ...cloudFeatures,
];

export const communityFeatures: string[] = [
  "Unlimited affiliate tracking",
  "Self-host on your own infrastructure",
  "Unlimited affiliates and revenue attribution",
  "Stripe, Paddle, and Polar integration",
  "Automated payouts (Tremendous and PayPal)",
  "Fraud checks and payout hold periods",
  "One-click migration (Rewardful, Tolt, FirstPromoter)",
  "Customizable commission durations",
  "First-click and last-click cookie attribution",
  "Unlimited organizations",
  "Open-source codebase",
];

export const enterpriseFeatures: string[] = [
  "Full-service data migration from existing platforms",
  "White-glove VPS setup and technical deployment",
  "Automated tax compliance and W-8 management for affiliate payouts",
  "Priority maintenance, support, and emergency response",
  "Custom integration and tailored API support",
  "Dedicated account manager",
];
