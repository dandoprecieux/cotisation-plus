export const PAWAPAY_SANDBOX_PROVIDERS = ["MTN_MOMO_CIV", "ORANGE_CIV"] as const;
export type PawaPayProvider = (typeof PAWAPAY_SANDBOX_PROVIDERS)[number];

export const PAWAPAY_PROVIDER_LABELS: Record<PawaPayProvider, string> = {
  MTN_MOMO_CIV: "MTN Mobile Money Côte d’Ivoire",
  ORANGE_CIV: "Orange Money Côte d’Ivoire",
};

export const PAWAPAY_SANDBOX_CURRENCY = "XOF";
export const PAWAPAY_SANDBOX_COUNTRY = "CIV";

export type PaymentDisplayStatus = "pending" | "completed" | "failed";
