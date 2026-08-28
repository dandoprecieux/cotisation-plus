import { Logo } from "@/components/Logo";
import { MoneyProgress } from "@/components/MoneyProgress";
import { Button } from "@/components/ui/button";
import { EVENT_LABELS, formatFcfa, type EventType } from "@shared/collection";
import { startLogin } from "@/const";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { AlertCircle, ArrowLeft, CalendarDays, CheckCircle2, Clock3, HeartHandshake, MessageCircle, Send, Share2, Smartphone, UsersRound, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";

function initials(name: string) { return name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase(); }

export default function CollectionPage() {
  const [, params] = useRoute("/c/:slug");
  const [, setLocation] = useLocation();
  const slug = params?.slug;
  const collectionQuery = useQuery({ queryKey: ["collection", "public", slug], queryFn: () => api.publicCollectionBySlug(slug!), enabled: Boolean(slug) });
  const [amount, setAmount] = useState("");
  const [contributorName, setContributorName] = useState("");
  const [message, setMessage] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [country, setCountry] = useState("");
  const [provider, setProvider] = useState("");
  const [depositId, setDepositId] = useState<string | null>(null);
  const [paymentState, setPaymentState] = useState<"pending" | "completed" | "failed" | null>(null);
  const [paymentFailureMessage, setPaymentFailureMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const paymentOptions = useQuery({ queryKey: ["payment-options"], queryFn: () => api.getPaymentOptions() });
  const countries = useMemo(() => Array.from(new Map((paymentOptions.data ?? []).map((item) => [item.country, item])).values()), [paymentOptions.data]);
  const selectedCountry = country || countries[0]?.country || "";
  const countryOptions = useMemo(() => (paymentOptions.data ?? []).filter((item) => item.country === selectedCountry), [paymentOptions.data, selectedCountry]);
  const selectedOption = useMemo(() => countryOptions.find((item) => item.provider === provider) ?? countryOptions[0], [countryOptions, provider]);
  const numericAmount = Number(amount);
  const exchangeQuote = useQuery({ queryKey: ["quote", numericAmount, selectedOption?.currency], queryFn: () => api.getQuote({ amount: Number.isInteger(numericAmount) && numericAmount > 0 ? numericAmount : 1, currency: selectedOption?.currency ?? "XOF" }), enabled: Boolean(selectedOption && Number.isInteger(numericAmount) && numericAmount > 0), retry: false });
  useEffect(() => { if (!country && countries[0]) setCountry(countries[0].country); }, [country, countries]);
  useEffect(() => { if (countryOptions[0] && !countryOptions.some((item) => item.provider === provider)) setProvider(countryOptions[0].provider); }, [countryOptions, provider]);
  const initiate = useMutation({
    mutationFn: (data: unknown) => api.initiateContribution(data),
    onSuccess: (payment: any) => {
      setDepositId(payment.depositId);
      setPaymentState(payment.status);
      setPaymentFailureMessage(payment.failureMessage ?? null);
      if (payment.status === "completed") {
        toast.success("Paiement confirmé. Merci pour votre contribution !");
        setAmount(""); setContributorName(""); setMessage(""); setPhoneNumber("");
        if (slug) queryClient.invalidateQueries({ queryKey: ["collection", "public", slug] });
      } else if (payment.status === "failed") toast.error(payment.failureMessage || "La demande de paiement a été refusée.");
      else toast.message("Confirmez maintenant la demande Mobile Money sur votre téléphone, puis vérifiez le paiement.");
    },
    onError: (error: any) => toast.error(error.message),
  });
  const paymentCheck = useQuery({ queryKey: ["payment-status", depositId ?? ""], queryFn: () => fetch(`/api/payments/deposits/${depositId}`).then(r => r.json() as Promise<any>), enabled: false, retry: false });
  const collection = collectionQuery.data;
  if (collectionQuery.isLoading) return <div className="public-loading"><Logo /><span>Ouverture de la collecte…</span></div>;
  if (!collection) return <div className="not-found-page"><Logo /><div><AlertCircle size={32} /><h1>Cette collecte est introuvable.</h1><p>Le lien est peut-être incomplet ou la page n'est plus disponible.</p><Button onClick={() => setLocation("/")}>Découvrir Cotisation+</Button></div></div>;

  const shareOnWhatsapp = () => { const text = `Participez à la collecte « ${collection.title} » : ${window.location.href}`; window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer"); };
  const submit = (event: React.FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!selectedOption) return; initiate.mutate({ slug: collection.slug, amount: Number(amount), contributorName, message: message || undefined, phoneNumber, country: selectedCountry, currency: selectedOption.currency, provider: selectedOption.provider }); };
  const verifyPayment = async () => {
    const result = await paymentCheck.refetch();
    if (!result.data) { toast.error("Le statut du paiement est indisponible pour le moment."); return; }
    setPaymentState(result.data.status);
    setPaymentFailureMessage(result.data.failureMessage ?? null);
    if (result.data.status === "completed") { toast.success("Paiement confirmé. Merci pour votre contribution !"); setAmount(""); setContributorName(""); setMessage(""); setPhoneNumber(""); if (slug) queryClient.invalidateQueries({ queryKey: ["collection", "public", slug] }); }
    else if (result.data.status === "failed") toast.error(result.data.failureMessage || "Le paiement n'a pas pu être finalisé.");
    else toast.message("Le paiement est toujours en cours. Réessayez dans un instant.");
  };
  const eventLabel = collection.eventType === "autre" && collection.customEventType ? collection.customEventType : EVENT_LABELS[collection.eventType as EventType];
  const pendingPayment = depositId && paymentState === "pending";
  return <div className="public-collection-page"><header className="public-header"><Logo /><div><button type="button" onClick={() => setLocation("/")}>Découvrir Cotisation+</button><Button variant="ghost" onClick={() => startLogin()}>Organiser une collecte</Button></div></header>
    <main className="collection-public-main"><div className="collection-public-nav"><button type="button" onClick={() => setLocation("/")}><ArrowLeft size={16} /> Accueil</button><button type="button" onClick={shareOnWhatsapp}><Share2 size={16} /> Partager</button></div>
      <div className="collection-public-grid"><section className="collection-story"><div className="public-cover">{collection.photoUrl ? <img src={collection.photoUrl} alt="Illustration de la collecte" /> : <div className="cover-fallback"><HeartHandshake size={45} /></div>}<span className="event-type-label">{eventLabel}</span></div><div className="story-content"><p className="public-organizer">Une collecte organisée par la communauté</p><h1>{collection.title}</h1><p className="public-description">{collection.description}</p><MoneyProgress current={collection.totalCollected} goal={collection.goalAmount} /><div className="collection-meta"><span><UsersRound size={17} /> {collection.contributorCount} personne{collection.contributorCount > 1 ? "s" : ""} ont participé</span>{collection.deadline && <span><CalendarDays size={17} /> Jusqu'au {new Date(collection.deadline).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</span>}</div><button type="button" className="whatsapp-share" onClick={shareOnWhatsapp}><MessageCircle size={18} /> Partager la collecte sur WhatsApp</button></div>{collection.latestContributions.length > 0 && <section className="public-contributions"><div className="public-contributions-head"><h2>Les derniers soutiens</h2><span>Chaque geste compte</span></div>{collection.latestContributions.map((contribution) => <div className="public-contribution" key={contribution.id}><span className="contributor-avatar">{initials(contribution.contributorName)}</span><div><strong>{contribution.contributorName}</strong>{contribution.message && <p>« {contribution.message} »</p>}</div><b>{formatFcfa(contribution.amount)}</b></div>)}</section>}</section>
        <aside className="contribution-panel"><div className="contribution-panel-head"><span className="heart-circle"><HeartHandshake size={20} /></span><div><p>Participer à la collecte</p><h2>Votre geste compte.</h2></div></div>{collection.isOpen ? <>{pendingPayment ? <div className="payment-state payment-pending"><Clock3 size={22} /><h3>Confirmez sur votre téléphone</h3><p>Une demande de {amount} {selectedOption?.currency ?? ""} a été envoyée via {selectedOption?.providerName ?? provider}. Votre contribution sera ajoutée seulement après confirmation.</p><Button type="button" className="contribution-submit" onClick={verifyPayment} disabled={paymentCheck.isFetching}>{paymentCheck.isFetching ? "Vérification…" : "Vérifier le paiement"}</Button><button type="button" className="payment-restart" onClick={() => { setDepositId(null); setPaymentState(null); setPaymentFailureMessage(null); }}>Modifier le paiement</button></div> : paymentState === "failed" ? <div className="payment-state payment-failed"><XCircle size={22} /><h3>Le paiement n'a pas abouti.</h3><p role="alert">{paymentFailureMessage || "Le paiement a été refusé par votre opérateur."}</p><p>Vous pouvez vérifier votre numéro, votre opérateur ou recommencer la demande.</p><Button type="button" onClick={() => { setDepositId(null); setPaymentState(null); setPaymentFailureMessage(null); }}>Réessayer</Button></div> : <form onSubmit={submit}><label className="field"><span>Pays de paiement</span><select aria-label="Pays de paiement" value={selectedCountry} onChange={(event) => setCountry(event.target.value)} disabled={paymentOptions.isLoading}>{paymentOptions.isLoading ? <option value="">Chargement des pays…</option> : countries.map((item) => <option key={item.country} value={item.country}>{item.countryName}</option>)}</select></label><label className="field"><span>Montant dans votre devise</span><div className="input-with-suffix"><input aria-label="Montant de votre contribution" type="number" inputMode="numeric" min={selectedOption?.minAmount ?? 1} max={selectedOption?.maxAmount} step="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Ex. 10 000" required /><strong>{selectedOption?.currency ?? "—"}</strong></div>{exchangeQuote.data && <small className="field-hint">Équivalent estimé : <strong>{formatFcfa(exchangeQuote.data.targetAmount)}</strong> · taux verrouillé au paiement</small>}{exchangeQuote.isError && <small className="field-hint">Le devis de change sera vérifié au moment du paiement.</small>}</label><label className="field"><span>Votre nom</span><input aria-label="Votre nom" value={contributorName} onChange={(event) => setContributorName(event.target.value)} placeholder="Ex. Awa Ndiaye" required /></label><label className="field"><span>Votre numéro Mobile Money</span><input aria-label="Votre numéro Mobile Money" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value.replace(/\D/g, ""))} inputMode="tel" placeholder={`${selectedOption?.dialCode ?? ""}…`} required /><small className="field-hint">Format international, sans + ni espace</small></label><label className="field"><span>Votre opérateur</span><select aria-label="Votre opérateur" value={provider || selectedOption?.provider || ""} onChange={(event) => setProvider(event.target.value)} disabled={paymentOptions.isLoading}>{paymentOptions.isLoading ? <option value="">Chargement des opérateurs…</option> : countryOptions.map((item) => <option key={item.provider} value={item.provider}>{item.providerName} · {item.currency}</option>)}</select></label><label className="field"><span>Un mot pour la famille <small>facultatif</small></span><textarea aria-label="Un mot pour la famille" value={message} onChange={(event) => setMessage(event.target.value)} rows={3} placeholder="Courage à toute la famille…" /></label><Button type="submit" className="contribution-submit" disabled={initiate.isPending || !selectedOption}>{initiate.isPending ? "Demande de paiement…" : <>Payer par Mobile Money <Smartphone size={16} /></>}</Button><p className="contribution-note"><CheckCircle2 size={14} /> Montant débité dans votre devise. L'équivalent FCFA est verrouillé avant paiement.</p></form>}</> : <div className="collection-closed"><CheckCircle2 size={22} /><h3>Cette collecte est clôturée.</h3><p>Merci à toutes les personnes qui ont participé.</p></div>}</aside>
      </div>
    </main><footer className="public-footer"><p>La solidarité, simplement organisée.</p><button type="button" onClick={() => setLocation("/")}>Cotisation+</button></footer>
  </div>;
}