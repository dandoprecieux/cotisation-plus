import { useAuth } from "@/_core/hooks/useAuth";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { startLogin } from "@/const";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PRICING_PLANS } from "@shared/pricing";
import { ArrowLeft, CheckCircle2, Clock3, ShieldCheck, Smartphone, UsersRound, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

export default function AssociationSubscription() {
  const { isAuthenticated, loading } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [country, setCountry] = useState("");
  const [provider, setProvider] = useState("");
  const [depositId, setDepositId] = useState<string | null>(null);
  const [paymentState, setPaymentState] = useState<"pending" | "active" | "failed" | null>(null);
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const [confirmedEndsAt, setConfirmedEndsAt] = useState<Date | string | null>(null);
  const [renewalMode, setRenewalMode] = useState(false);
  const subscriptionQuery = useQuery({ queryKey: ["subscriptions"], queryFn: () => api.getMySubscriptions(), enabled: isAuthenticated });
  const paymentOptions = useQuery({ queryKey: ["payment-options"], queryFn: () => api.getPaymentOptions() });
  const countries = useMemo(() => Array.from(new Map((paymentOptions.data ?? []).map((item: any) => [item.country, item])).values()), [paymentOptions.data]);
  const selectedCountry = country || countries[0]?.country || "";
  const countryOptions = useMemo(() => (paymentOptions.data ?? []).filter((item: any) => item.country === selectedCountry), [paymentOptions.data, selectedCountry]);
  const selectedOption = useMemo(() => countryOptions.find((item: any) => item.provider === provider) ?? countryOptions[0], [countryOptions, provider]);
  const initiate = useMutation({
    mutationFn: (data: unknown) => api.initiateSubscription(data),
    onSuccess: (subscription: any) => {
      setDepositId(subscription.depositId);
      setPaymentState(subscription.status);
      setFailureMessage(subscription.failureMessage ?? null);
      setConfirmedEndsAt(subscription.endsAt ?? null);
      if (subscription.status === "active") {
        setRenewalMode(false);
        toast.success("Votre offre Association est activée pour un mois.");
        queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
      } else if (subscription.status === "failed") toast.error(subscription.failureMessage || "Le paiement de l'abonnement a été refusé.");
      else toast.message("Confirmez l'autorisation de 5 000 FCFA sur votre téléphone.");
    },
    onError: (error: any) => toast.error(error.message),
  });
  const statusQuery = useQuery({
    queryKey: ["deposit-status", depositId ?? ""],
    queryFn: () => fetch(`/api/payments/deposits/${depositId}`).then(r => r.json() as Promise<any>),
    enabled: false,
    retry: false,
  });

  const verifyPayment = async () => {
    const result = await statusQuery.refetch();
    if (!result.data) { toast.error("Le statut du paiement est indisponible pour le moment."); return; }
    setPaymentState(result.data.status);
    setFailureMessage(result.data.failureMessage ?? null);
    setConfirmedEndsAt(result.data.endsAt ?? null);
    if (result.data.status === "active") {
      setRenewalMode(false);
      toast.success("Votre offre Association est activée pour un mois.");
      queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
    } else if (result.data.status === "failed") toast.error(result.data.failureMessage || "Le paiement de l'abonnement a été refusé.");
    else toast.message("Le paiement est toujours en cours. Réessayez dans un instant.");
  };

  useEffect(() => {
    if (!loading && !isAuthenticated) startLogin();
  }, [isAuthenticated, loading]);
  useEffect(() => { if (!country && countries[0]) setCountry(countries[0].country); }, [country, countries]);
  useEffect(() => { if (countryOptions[0] && !countryOptions.some((item) => item.provider === provider)) setProvider(countryOptions[0].provider); }, [countryOptions, provider]);

  if (loading) return <div className="public-loading"><Logo /><span>Ouverture de votre espace Association…</span></div>;
  if (!isAuthenticated) {
    return <div className="public-loading"><Logo /><span>Connexion à votre espace organisateur…</span></div>;
  }

  const activeSubscription = subscriptionQuery.data?.status === "active" ? subscriptionQuery.data : null;
  const activeEndsAt = paymentState === "active" ? confirmedEndsAt : activeSubscription?.endsAt;
  const isAssociationActive = !renewalMode && (paymentState === "active" || Boolean(activeSubscription));
  const resetPayment = (forRenewal = false) => { setDepositId(null); setPaymentState(null); setFailureMessage(null); setConfirmedEndsAt(null); setRenewalMode(forRenewal); };
  const pendingPayment = paymentState === "pending" && depositId;

  return <div className="association-page">
    <header className="public-header association-header"><Logo /><Button variant="ghost" onClick={() => setLocation("/dashboard")}>Retour au tableau de bord</Button></header>
    <main className="association-main">
      <button className="association-back" type="button" onClick={() => setLocation("/")}><ArrowLeft size={16} /> Voir les offres</button>
      <section className="association-grid">
        <div className="association-summary">
          <span className="association-icon"><UsersRound size={24} /></span>
          <p className="eyebrow eyebrow-coral">Pour les collectifs</p>
          <h1>Votre Association garde toute sa simplicité.</h1>
          <p>Réglez votre accès mensuel en Mobile Money. Dès la confirmation pawaPay, vos collectes passent à <strong>0 % de commission</strong>.</p>
          <ul><li><CheckCircle2 size={18} /> 5 000 FCFA pour un mois d’accès</li><li><CheckCircle2 size={18} /> Collectes et historique multi-événements</li><li><CheckCircle2 size={18} /> Activation après paiement confirmé uniquement</li></ul>
          <div className="association-security"><ShieldCheck size={18} /><span>Votre autorisation est demandée directement par votre opérateur Mobile Money.</span></div>
        </div>
        <aside className="association-payment-card">
          <div className="association-price"><span>Offre Association</span><strong>{PRICING_PLANS.association.monthlyPrice.toLocaleString("fr-FR")} <small>FCFA</small></strong><p>Un mois d’accès, à renouveler depuis votre espace organisateur.</p></div>
          {isAssociationActive && !pendingPayment && paymentState !== "failed" ? <div className="association-status association-active"><CheckCircle2 size={26} /><h2>Offre Association active</h2><p>Votre accès est actif jusqu’au {activeEndsAt ? new Date(activeEndsAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "prochain renouvellement"}.</p><Button onClick={() => resetPayment(true)}>Prolonger d’un mois</Button></div> : pendingPayment ? <div className="association-status association-pending"><Clock3 size={26} /><h2>Confirmez sur votre téléphone</h2><p>Autorisez le règlement de l’offre Association via {selectedOption?.providerName ?? provider}. Votre accès sera activé après confirmation.</p>{activeSubscription && <p className="association-renewal-note">Votre offre actuelle reste active jusqu’au {activeSubscription.endsAt ? new Date(activeSubscription.endsAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "son échéance prévue"}.</p>}<Button onClick={verifyPayment} disabled={statusQuery.isFetching}>{statusQuery.isFetching ? "Vérification…" : "Vérifier le paiement"}</Button><button type="button" className="payment-restart" onClick={() => resetPayment(Boolean(activeSubscription))}>Modifier le paiement</button></div> : paymentState === "failed" ? <div className="association-status association-failed"><XCircle size={26} /><h2>Le paiement n’a pas abouti.</h2><p role="alert">{failureMessage || "Le paiement a été refusé par votre opérateur."}</p>{activeSubscription && <p className="association-renewal-note">Votre offre actuelle reste active jusqu’au {activeSubscription.endsAt ? new Date(activeSubscription.endsAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "son échéance prévue"}.</p>}<p>Vérifiez votre numéro ou votre opérateur, puis recommencez.</p><Button onClick={() => resetPayment(Boolean(activeSubscription))}>Réessayer</Button></div> : <form className="association-form" onSubmit={(event) => { event.preventDefault(); if (selectedOption) initiate.mutate({ phoneNumber, country: selectedCountry, currency: selectedOption.currency, provider: selectedOption.provider }); }}><label className="field"><span>Pays de paiement</span><select aria-label="Pays de paiement" value={selectedCountry} onChange={(event) => setCountry(event.target.value)}>{countries.map((item) => <option key={item.country} value={item.country}>{item.countryName}</option>)}</select></label><label className="field"><span>Votre numéro Mobile Money</span><input aria-label="Votre numéro Mobile Money" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value.replace(/\D/g, ""))} inputMode="tel" placeholder={`${selectedOption?.dialCode ?? ""}…`} required /><small className="field-hint">Format international, sans + ni espace</small></label><label className="field"><span>Votre opérateur</span><select aria-label="Votre opérateur" value={provider || selectedOption?.provider || ""} onChange={(event) => setProvider(event.target.value)}>{countryOptions.map((item) => <option key={item.provider} value={item.provider}>{item.providerName} · {item.currency}</option>)}</select></label><Button type="submit" className="contribution-submit" disabled={initiate.isPending || !selectedOption}>{initiate.isPending ? "Demande de paiement…" : <>Activer Association <Smartphone size={16} /></>}</Button><p className="association-note">Le tarif est de 5 000 FCFA par mois ; votre opérateur débite l’équivalent dans la devise choisie. Le renouvellement est manuel.</p></form>}</aside>
      </section>
    </main>
  </div>;
}
