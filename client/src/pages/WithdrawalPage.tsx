import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { formatFcfa } from "@shared/collection";
import { Landmark, LoaderCircle, ShieldCheck, Smartphone, WalletCards } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

export default function WithdrawalPage() {
  const [, params] = useRoute("/retraits/:slug");
  const [, setLocation] = useLocation();
  const slug = params?.slug ?? "";
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: ["withdrawal-overview", slug], queryFn: () => api.getWithdrawals(), enabled: Boolean(slug) });
  const options = useQuery({ queryKey: ["payment-options"], queryFn: () => api.getPaymentOptions() });
  const [country, setCountry] = useState("");
  const [provider, setProvider] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [destinationId, setDestinationId] = useState<number | null>(null);
  const [amount, setAmount] = useState("");

  const xofPayoutOptions = useMemo(() => (options.data ?? []).filter((item) => item.currency === "XOF"), [options.data]);
  const countries = useMemo(() => Array.from(new Map(xofPayoutOptions.map((item) => [item.country, item])).values()), [xofPayoutOptions]);
  const countryOptions = useMemo(() => xofPayoutOptions.filter((item) => item.country === country), [xofPayoutOptions, country]);
  const selectedOption = useMemo(() => countryOptions.find((item) => item.provider === provider) ?? countryOptions[0], [countryOptions, provider]);

  useEffect(() => {
    if (!country && countries[0]) setCountry(countries[0].country);
  }, [country, countries]);
  useEffect(() => {
    if (countryOptions[0] && !countryOptions.some((item) => item.provider === provider)) setProvider(countryOptions[0].provider);
  }, [countryOptions, provider]);
  useEffect(() => {
    const verified = (overview.data?.destinations ?? []).filter((destination) => destination.status === "verified" && destination.currency === "XOF");
    if (verified.length === 1 && destinationId !== verified[0].id) setDestinationId(verified[0].id);
    if (destinationId && !verified.some((destination) => destination.id === destinationId)) setDestinationId(null);
  }, [overview.data?.destinations, destinationId]);

  const registerDestination = useMutation({
    mutationFn: (data: unknown) => api.registerMobileMoneyDestination(data),
    onSuccess: () => { toast.success("Numéro validé avec pawaPay. Il est prêt pour le contrôle administratif du payout."); setPhoneNumber(""); queryClient.invalidateQueries({ queryKey: ["withdrawal-overview", slug] }); },
    onError: (error) => toast.error(error.message),
  });
  const requestWithdrawal = useMutation({
    mutationFn: (data: unknown) => api.requestWithdrawal(data),
    onSuccess: () => { toast.success("Demande de retrait enregistrée pour contrôle."); setAmount(""); queryClient.invalidateQueries({ queryKey: ["withdrawal-overview", slug] }); },
    onError: (error) => toast.error(error.message),
  });

  if (overview.isLoading) return <DashboardLayout><div className="withdrawal-loading"><LoaderCircle size={24} /> Chargement du retrait…</div></DashboardLayout>;
  if (!overview.data) return <DashboardLayout><div className="withdrawal-loading">Cette collecte est introuvable.</div></DashboardLayout>;
  const verifiedDestinations = overview.data.destinations.filter((destination) => destination.status === "verified" && destination.currency === "XOF");
  const requestedAmount = Number(amount) || 0;
  const payoutFeeAmount = overview.data.payoutFeeAmount;
  const reservedAmount = requestedAmount + payoutFeeAmount;
  const grossConfirmedAmount = overview.data.grossConfirmedAmount ?? overview.data.availableBalance;
  const platformCommissionAmount = overview.data.platformCommissionAmount ?? 0;
  const reservedWithdrawalAmount = overview.data.reservedWithdrawalAmount ?? 0;
  const safetyHoldCount = overview.data.safetyHoldCount ?? 0;
  const safetyHoldAmount = overview.data.safetyHoldAmount ?? 0;
  const safetyHoldMessage = safetyHoldCount > 0
    ? `${formatFcfa(safetyHoldAmount)} provenant de ${safetyHoldCount} contribution${safetyHoldCount > 1 ? "s" : ""} confirmée${safetyHoldCount > 1 ? "s" : ""} reste temporairement bloqué${safetyHoldCount > 1 ? "s" : ""} pendant la période de sécurité. Disponibilité prévue le ${new Date(overview.data.nextAvailableAt!).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}.`
    : overview.data.availableBalance === 0
      ? "Aucun fonds confirmé et éligible au retrait pour le moment. Une contribution devient disponible 24 heures après sa confirmation pawaPay."
      : null;

  return <DashboardLayout><main className="withdrawal-page"><button type="button" className="withdrawal-back" onClick={() => setLocation("/dashboard")}>← Retour au tableau de bord</button><header className="withdrawal-heading"><div><p className="dashboard-kicker">RETRAIT MOBILE MONEY</p><h1>Récupérer les fonds de la collecte</h1><p>Les contributions confirmées sont immédiatement disponibles au retrait. Chaque envoi reste soumis au contrôle de l’administrateur et à la confirmation Mobile Money.</p></div><span className="withdrawal-icon"><WalletCards size={23} /></span></header><section className="withdrawal-balance"><div><span>Solde disponible au retrait</span><strong>{formatFcfa(overview.data.availableBalance)}</strong><small>Après commissions Cotisation+ et réservations de retrait</small></div><div><ShieldCheck size={21} /><p>Chaque retrait est contrôlé, puis confirmé par Mobile Money avant d’être finalisé.</p></div></section><section className="withdrawal-quote withdrawal-balance-breakdown" aria-label="Détail du solde de retrait"><span>Total des contributions confirmées <b>{formatFcfa(grossConfirmedAmount)}</b></span><span>Commission Cotisation+ <b>− {formatFcfa(platformCommissionAmount)}</b></span><span>Retraits déjà réservés <b>− {formatFcfa(reservedWithdrawalAmount)}</b></span></section>{safetyHoldMessage && <p className="withdrawal-notice withdrawal-availability-notice" role="status">{safetyHoldMessage}</p>}<section className="withdrawal-grid"><article className="withdrawal-card"><div className="withdrawal-card-heading"><Smartphone size={19} /><div><h2>Destination Mobile Money</h2><p>Ajoutez le portefeuille qui recevra les fonds en FCFA.</p></div></div><p className="withdrawal-notice">Le numéro est contrôlé par pawaPay pour le pays et l’opérateur choisis, puis le payout reste soumis à la validation de l’administrateur. Les retraits dans une autre devise seront proposés après configuration du règlement de change.</p><form onSubmit={(event) => { event.preventDefault(); if (!selectedOption) return; registerDestination.mutate({ country, currency: selectedOption.currency, provider: selectedOption.provider, phoneNumber }); }} className="withdrawal-form"><label><span>Pays</span><select aria-label="Pays de destination" value={country} onChange={(event) => setCountry(event.target.value)} disabled={!countries.length}>{countries.map((item) => <option key={item.country} value={item.country}>{item.countryName}</option>)}</select></label><label><span>Opérateur</span><select aria-label="Opérateur de destination" value={provider} onChange={(event) => setProvider(event.target.value)} disabled={!countryOptions.length}>{countryOptions.map((item) => <option key={item.provider} value={item.provider}>{item.providerName} · {item.currency}</option>)}</select></label><label><span>Numéro Mobile Money</span><input aria-label="Numéro Mobile Money de destination" inputMode="tel" placeholder={`${selectedOption?.dialCode ?? ""}…`} value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value.replace(/\D/g, ""))} required disabled={!selectedOption} /></label><Button type="submit" disabled={!selectedOption || registerDestination.isPending}>{registerDestination.isPending ? "Validation du numéro…" : "Valider le numéro"}</Button></form><div className="destination-list">{overview.data.destinations.length ? overview.data.destinations.map((destination) => <div key={destination.id}><span><Smartphone size={14} /> {destination.provider} · {destination.phoneNumber}</span><b className={`destination-${destination.status}`}>{destination.status === "verified" ? "Validé pawaPay" : destination.status === "pending" ? "À contrôler" : "Désactivée"}</b></div>) : <p>Aucune destination enregistrée.</p>}</div></article><article className="withdrawal-card"><div className="withdrawal-card-heading"><Landmark size={19} /><div><h2>Demander un retrait</h2><p>Le montant net est envoyé après vérification de la destination et du solde.</p></div></div><form onSubmit={(event) => { event.preventDefault(); if (!destinationId) return; requestWithdrawal.mutate({ slug, destinationId, amount: Number(amount) }); }} className="withdrawal-form"><label><span>Montant à envoyer</span><input aria-label="Montant de retrait" type="number" min="1" max={overview.data.availableBalance} placeholder="0" value={amount} onChange={(event) => setAmount(event.target.value)} required /><small>Solde disponible : {formatFcfa(overview.data.availableBalance)}</small></label>{requestedAmount > 0 && <div className="withdrawal-quote" aria-live="polite"><span>Montant reçu sur le portefeuille <b>{formatFcfa(requestedAmount)}</b></span><span>Frais de retrait Cotisation+ <b>{formatFcfa(payoutFeeAmount)}</b></span><span>Solde immobilisé <b>{formatFcfa(reservedAmount)}</b></span></div>}<label><span>Destination validée par pawaPay</span><select aria-label="Destination validée par pawaPay" value={destinationId ?? ""} onChange={(event) => setDestinationId(Number(event.target.value))}><option value="" disabled>Choisir un portefeuille</option>{verifiedDestinations.map((destination) => <option key={destination.id} value={destination.id}>{destination.provider} · {destination.phoneNumber} · {destination.currency}</option>)}</select></label><Button type="submit" disabled={!destinationId || requestWithdrawal.isPending}>{requestWithdrawal.isPending ? "Enregistrement…" : "Demander le retrait"}</Button></form>{!verifiedDestinations.length && <p className="withdrawal-notice">Enregistrez un numéro Mobile Money compatible : Cotisation+ le contrôlera immédiatement auprès de pawaPay.</p>}<div className="withdrawal-history"><h3>Historique des retraits</h3>{overview.data.withdrawals.length ? overview.data.withdrawals.map((withdrawal) => <div key={withdrawal.id}><span>{formatFcfa(withdrawal.amount)}</span><b>{withdrawal.status === "pending_review" ? "En contrôle" : withdrawal.status}</b></div>) : <p>Aucun retrait demandé pour cette collecte.</p>}</div></article></section></main></DashboardLayout>;
}
