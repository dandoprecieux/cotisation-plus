export const WITHDRAWAL_SAFETY_HOLD_HOURS = 0;
// Cotisation+ ne facture pas de frais de retrait à l’organisateur dans la version actuelle.
// Les éventuels frais négociés avec pawaPay restent à la charge de la plateforme et ne réduisent pas le montant envoyé.
export const ORGANIZER_PAYOUT_FEE_FCFA = 0;

export type SettlementContribution = {
  amount: number;
  commissionPercent: number;
  completedAt: Date | null;
};

export type SettlementWithdrawal = {
  amount: number;
  payoutFeeAmount: number;
  status: "pending_review" | "accepted" | "processing" | "completed" | "failed" | "cancelled";
};

export function commissionAmount(amount: number, commissionPercent: number) {
  return Math.round(amount * commissionPercent / 100);
}

export function getOrganizerPayoutFeeAmount(input: { amount: number; currency: string }) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) return 0;
  return input.currency === "XOF" ? ORGANIZER_PAYOUT_FEE_FCFA : 0;
}

export function calculateWithdrawableBalance(input: {
  contributions: SettlementContribution[];
  withdrawals: SettlementWithdrawal[];
  now: Date;
}) {
  const settledContributions = input.contributions.reduce((total, contribution) => {
    if (!contribution.completedAt) return total;
    return total + contribution.amount - commissionAmount(contribution.amount, contribution.commissionPercent);
  }, 0);
  const reservedWithdrawals = input.withdrawals
    .filter((withdrawal) => ["pending_review", "accepted", "processing", "completed"].includes(withdrawal.status))
    .reduce((total, withdrawal) => total + withdrawal.amount + withdrawal.payoutFeeAmount, 0);
  return Math.max(0, settledContributions - reservedWithdrawals);
}

export function canRequestWithdrawal(input: {
  amount: number;
  payoutFeeAmount: number;
  availableBalance: number;
  destinationVerified: boolean;
}) {
  if (!input.destinationVerified) return { ok: false as const, reason: "La destination Mobile Money doit être vérifiée avant le retrait." };
  if (!Number.isInteger(input.amount) || input.amount <= 0) return { ok: false as const, reason: "Indiquez un montant de retrait valide." };
  if (input.amount + input.payoutFeeAmount > input.availableBalance) return { ok: false as const, reason: "Le montant demandé dépasse le solde disponible après frais." };
  return { ok: true as const };
}
