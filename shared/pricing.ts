export const PRICING_PLANS = {
  free: {
    id: "free",
    name: "Gratuit",
    monthlyPrice: 0,
    collectionCommissionPercent: 3,
    multiCollectionHistory: false,
  },
  association: {
    id: "association",
    name: "Association",
    monthlyPrice: 5000,
    collectionCommissionPercent: 0,
    multiCollectionHistory: true,
  },
} as const;

export type PricingPlanId = keyof typeof PRICING_PLANS;
