import { ENV } from "./_core/env";

type PawaFailure = { failureCode?: string; failureMessage?: string };
type PawaDepositResponse = { depositId?: string; status?: string; failureReason?: PawaFailure; created?: string };
type PawaDepositLookup = { status?: "FOUND" | "NOT_FOUND"; data?: { depositId: string; status: string; providerTransactionId?: string; failureReason?: PawaFailure } };
type PawaPayoutResponse = { payoutId?: string; status?: string; failureReason?: PawaFailure; created?: string };
type PawaPayoutLookup = { status?: "FOUND" | "NOT_FOUND"; data?: { payoutId: string; status: string; providerTransactionId?: string; failureReason?: PawaFailure } };

export type PawaPayOperation = "DEPOSIT" | "PAYOUT";
type PawaOperationConfig = { minAmount?: string; maxAmount?: string; decimalsInAmount?: "NONE" | "TWO_PLACES"; status?: "OPERATIONAL" | "DELAYED" | "CLOSED"; authType?: "PROVIDER_AUTH" | "PREAUTH" | "REDIRECT_AUTH" };
type PawaActiveConfiguration = {
  countries?: Array<{
    country: string;
    prefix?: string;
    displayName?: { fr?: string; en?: string };
    providers?: Array<{
      provider: string;
      displayName?: string;
      currencies?: Array<{ currency: string; operationTypes?: Partial<Record<PawaPayOperation, PawaOperationConfig>> }>;
    }>;
  }>;
};

export type PawaPayPaymentOption = {
  country: string;
  countryName: string;
  dialCode: string;
  provider: string;
  providerName: string;
  currency: string;
  minAmount: number;
  maxAmount: number;
  decimalsInAmount: "NONE" | "TWO_PLACES";
  status: "OPERATIONAL" | "DELAYED" | "CLOSED";
  authType?: "PROVIDER_AUTH" | "PREAUTH" | "REDIRECT_AUTH";
};

/**
 * Retourne les headers d'authentification pour les requêtes PawaPay
 * @throws Error si le token API n'est pas configuré
 */
function tokenHeaders(): { Authorization: string; "Content-Type": string } {
  if (!ENV.pawaPayApiToken) {
    throw new Error("PawaPay API token is not configured. Please set PAWAPAY_API_TOKEN environment variable.");
  }
  return { Authorization: `Bearer ${ENV.pawaPayApiToken}`, "Content-Type": "application/json" };
}

async function readJson(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body?.failureReason?.failureMessage || body?.message || `Erreur pawaPay (${response.status})`;
    throw new Error(detail);
  }
  return body;
}

export async function initiatePawaPayDeposit(input: { depositId: string; amount: number; currency: string; phoneNumber: string; provider: string; clientReferenceId: string }) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/deposits`, {
    method: "POST",
    headers: tokenHeaders(),
    body: JSON.stringify({
      depositId: input.depositId,
      amount: String(input.amount),
      currency: input.currency,
      payer: { type: "MMO", accountDetails: { phoneNumber: input.phoneNumber, provider: input.provider } },
      clientReferenceId: input.clientReferenceId,
      customerMessage: "Cotisation Plus",
    }),
  });
  return readJson(response) as Promise<PawaDepositResponse>;
}

export async function getPawaPayDeposit(depositId: string) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/deposits/${depositId}`, { headers: tokenHeaders() });
  return readJson(response) as Promise<PawaDepositLookup>;
}

export async function getPawaPayActiveConfiguration(operationType: PawaPayOperation) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/active-conf?operationType=${operationType}`, { headers: tokenHeaders() });
  return readJson(response) as Promise<PawaActiveConfiguration>;
}

export function flattenPawaPayPaymentOptions(configuration: PawaActiveConfiguration, operationType: PawaPayOperation): PawaPayPaymentOption[] {
  return (configuration.countries ?? []).flatMap((country) => (country.providers ?? []).flatMap((provider) => (provider.currencies ?? []).flatMap((currency) => {
    const operation = currency.operationTypes?.[operationType];
    if (!operation) return [];
    return [{
      country: country.country,
      countryName: country.displayName?.fr || country.displayName?.en || country.country,
      dialCode: country.prefix ?? "",
      provider: provider.provider,
      providerName: provider.displayName ?? provider.provider,
      currency: currency.currency,
      minAmount: Number(operation.minAmount ?? 0),
      maxAmount: Number(operation.maxAmount ?? Number.MAX_SAFE_INTEGER),
      decimalsInAmount: operation.decimalsInAmount ?? "NONE",
      status: operation.status ?? "CLOSED",
      authType: operation.authType,
    }];
  })));
}

export async function predictPawaPayProvider(phoneNumber: string) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/predict-provider`, {
    method: "POST",
    headers: tokenHeaders(),
    body: JSON.stringify({ phoneNumber }),
  });
  return readJson(response) as Promise<{ country?: string; provider?: string; phoneNumber?: string; failureReason?: PawaFailure }>;
}

export async function initiatePawaPayPayout(input: { payoutId: string; amount: number; currency: string; phoneNumber: string; provider: string; clientReferenceId: string }) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/payouts`, {
    method: "POST",
    headers: tokenHeaders(),
    body: JSON.stringify({
      payoutId: input.payoutId,
      amount: String(input.amount),
      currency: input.currency,
      recipient: { type: "MMO", accountDetails: { phoneNumber: input.phoneNumber, provider: input.provider } },
      clientReferenceId: input.clientReferenceId,
      customerMessage: "Cotisation Plus",
    }),
  });
  return readJson(response) as Promise<PawaPayoutResponse>;
}

export async function getPawaPayPayout(payoutId: string) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/payouts/${payoutId}`, { headers: tokenHeaders() });
  return readJson(response) as Promise<PawaPayoutLookup>;
}
