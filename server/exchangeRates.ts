import { ENV } from "./_core/env";

type ExchangeRatePayload = { result?: string; conversion_rates?: Record<string, number> };

export type ExchangeQuote = {
  sourceCurrency: string;
  targetCurrency: string;
  sourceAmount: number;
  targetAmount: number;
  rate: number;
  quotedAt: Date;
};

export async function quoteToXof(sourceAmount: number, sourceCurrency: string): Promise<ExchangeQuote> {
  if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) throw new Error("Le montant de paiement est invalide.");
  if (sourceCurrency === "XOF") return { sourceCurrency, targetCurrency: "XOF", sourceAmount, targetAmount: Math.round(sourceAmount), rate: 1, quotedAt: new Date() };
  if (!ENV.exchangeRateApiKey) throw new Error("La source de change n’est pas configurée.");
  const response = await fetch(`https://v6.exchangerate-api.com/v6/${ENV.exchangeRateApiKey}/latest/XOF`);
  const payload = await response.json().catch(() => ({})) as ExchangeRatePayload;
  const currencyPerXof = payload.conversion_rates?.[sourceCurrency];
  if (!response.ok || payload.result !== "success" || !currencyPerXof || currencyPerXof <= 0) {
    throw new Error("Le taux de change de cette devise est indisponible. Réessayez dans quelques instants.");
  }
  const rate = 1 / currencyPerXof;
  return { sourceCurrency, targetCurrency: "XOF", sourceAmount, targetAmount: Math.round(sourceAmount * rate), rate, quotedAt: new Date() };
}

export async function quoteFromXof(sourceAmount: number, targetCurrency: string): Promise<ExchangeQuote> {
  if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) throw new Error("Le montant de référence est invalide.");
  if (targetCurrency === "XOF") return { sourceCurrency: "XOF", targetCurrency, sourceAmount, targetAmount: Math.round(sourceAmount), rate: 1, quotedAt: new Date() };
  if (!ENV.exchangeRateApiKey) throw new Error("La source de change n’est pas configurée.");
  const response = await fetch(`https://v6.exchangerate-api.com/v6/${ENV.exchangeRateApiKey}/latest/XOF`);
  const payload = await response.json().catch(() => ({})) as ExchangeRatePayload;
  const rate = payload.conversion_rates?.[targetCurrency];
  if (!response.ok || payload.result !== "success" || !rate || rate <= 0) {
    throw new Error("Le taux de change de cette devise est indisponible. Réessayez dans quelques instants.");
  }
  return { sourceCurrency: "XOF", targetCurrency, sourceAmount, targetAmount: Math.round(sourceAmount * rate), rate, quotedAt: new Date() };
}
