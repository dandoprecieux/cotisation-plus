import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMutation } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { CheckCircle2, Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function ShareExperience() {
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submit = useMutation({
    mutationFn: (data: { rating: number; message: string }) => api.createTestimonial(data),
    onSuccess: () => { setSubmitted(true); toast.success("Votre retour a été transmis pour vérification."); },
    onError: (error: any) => toast.error(error.message || "Impossible d'envoyer votre retour."),
  });
  const canSubmit = rating > 0 && message.trim().length >= 20;
  const send = () => { if (canSubmit) submit.mutate({ rating, message: message.trim() }); };
  return <DashboardLayout><div className="experience-page dashboard-page"><div className="dashboard-heading"><div><p className="dashboard-kicker">Retour d’expérience</p><h1>Comment Cotisation+ vous aide ?</h1><p>Partagez un retour honnête sur votre expérience. Aucun témoignage n’est publié automatiquement.</p></div></div>{submitted ? <section className="experience-success"><CheckCircle2 size={34} /><h2>Merci pour votre retour.</h2><p>Il a été reçu et restera en attente de vérification avant toute publication éventuelle.</p></section> : <section className="experience-form"><div><h2>Votre évaluation</h2><p>Choisissez une note puis racontez ce qui vous a été utile ou ce qui doit encore s’améliorer.</p></div><div className="star-picker" role="radiogroup" aria-label="Votre note"><span>{rating ? `${rating} sur 5` : "Choisissez une note"}</span><div>{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} étoile${value > 1 ? "s" : ""}`} className={value <= rating ? "star-active" : ""} onClick={() => setRating(value)}><Star size={25} fill="currentColor" /></button>)}</div></div><label className="field" htmlFor="testimonial-message"><span>Votre retour <b>*</b></span><Textarea id="testimonial-message" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Par exemple : ce qui a facilité l’organisation, ce qui doit être amélioré, ou ce qui vous a rassuré…" maxLength={800} rows={7} /><small>{message.length}/800 caractères — minimum 20 caractères.</small></label><div className="experience-disclosure"><CheckCircle2 size={17} /><p>Votre retour n’apparaîtra jamais sur le site sans vérification. La note et le texte sont soumis pour modération.</p></div><Button onClick={send} disabled={!canSubmit || submit.isPending}>{submit.isPending ? "Envoi…" : "Envoyer mon retour"}</Button></section>}</div></DashboardLayout>;
}
