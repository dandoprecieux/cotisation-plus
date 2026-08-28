import { useAuth } from "@/_core/hooks/useAuth";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { EVENT_LABELS, EVENT_TYPES, type EventType } from "@shared/collection";
import { ImagePlus, Info, ArrowRight, CheckCircle2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

type FormState = {
  title: string;
  description: string;
  eventType: EventType;
  customEventType: string;
  goalAmount: string;
  deadline: string;
  photoDataUrl?: string;
};

const initialState: FormState = { title: "", description: "", eventType: "obseques", customEventType: "", goalAmount: "", deadline: "" };

export default function NewCollection() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [form, setForm] = useState<FormState>(initialState);
  const queryClient = useQueryClient();
  const createCollection = useMutation({
    mutationFn: (data: unknown) => api.createCollection(data),
    onSuccess: (data: any) => {
      toast.success("Votre collecte est prête à être partagée.");
      setLocation(`/c/${data.slug}`);
      queryClient.invalidateQueries({ queryKey: ["collections"] });
    },
    onError: (error: any) => toast.error(error.message),
  });

  const canSubmit = useMemo(
    () => form.title.trim().length >= 4 && form.description.trim().length >= 10 && Number(form.goalAmount) >= 5000 && (form.eventType !== "autre" || form.customEventType.trim().length >= 2),
    [form],
  );

  useEffect(() => {
    if (!isAuthenticated) setLocation("/");
  }, [isAuthenticated, setLocation]);

  if (!isAuthenticated) return <div className="public-loading"><Logo /><span>Redirection vers l’accueil…</span></div>;

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));

  const handlePhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.match(/^image\/(png|jpeg|webp)$/)) { toast.error("Choisissez une image PNG, JPEG ou WebP."); return; }
    if (file.size > 2_000_000) { toast.error("La photo ne doit pas dépasser 2 Mo."); return; }
    const reader = new FileReader();
    reader.onload = () => update("photoDataUrl", String(reader.result));
    reader.readAsDataURL(file);
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) { toast.error("Complétez les informations essentielles de la collecte."); return; }
    createCollection.mutate({
      title: form.title.trim(),
      description: form.description.trim(),
      eventType: form.eventType,
      customEventType: form.eventType === "autre" ? form.customEventType.trim() : undefined,
      goalAmount: Number(form.goalAmount),
      deadline: form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : undefined,
      photoDataUrl: form.photoDataUrl,
    });
  };

  return (
    <div className="creation-page"><header className="creation-header"><Logo /><button className="quiet-link" type="button" onClick={() => setLocation("/dashboard")}>Retour au tableau de bord</button></header>
      <main className="creation-main"><section className="creation-intro"><div className="eyebrow eyebrow-coral">Nouvelle collecte</div><h1>On la crée en <em>2 minutes.</em></h1><p>Renseignez l’essentiel. Vous recevrez ensuite un lien à transmettre directement à vos proches.</p><div className="creation-steps"><span className="active"><i>1</i> Les informations</span><span><i>2</i> Le partage</span></div></section>
        <form className="collection-form" onSubmit={submit}>
          <div className="form-section"><div className="form-section-heading"><span>01</span><div><h2>Votre événement</h2><p>Les informations visibles par les contributeurs.</p></div></div>
            <label className="field"><span>Titre de la collecte <b>*</b></span><input value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="Ex. Obsèques de notre maman, Mme Ndiaye" maxLength={160} /></label>
            <label className="field"><span>Type d’événement <b>*</b></span><select value={form.eventType} onChange={(event) => update("eventType", event.target.value as EventType)}>{EVENT_TYPES.map((type) => <option key={type} value={type}>{EVENT_LABELS[type]}</option>)}</select></label>
            {form.eventType === "autre" && <label className="field"><span>Précisez le type de collecte <b>*</b></span><input value={form.customEventType} onChange={(event) => update("customEventType", event.target.value)} placeholder="Ex. Anniversaire, soutien scolaire, projet solidaire…" maxLength={100} autoFocus /></label>}
            <label className="field"><span>Quelques mots pour la famille <b>*</b></span><textarea value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="Expliquez à quoi cette cotisation va servir et ce qui est important pour la famille…" rows={5} maxLength={2000} /></label>
          </div>
          <div className="form-section"><div className="form-section-heading"><span>02</span><div><h2>Votre objectif</h2><p>Vous pourrez toujours suivre l’avancée de la collecte.</p></div></div>
            <div className="form-split"><label className="field"><span>Objectif à atteindre <b>*</b></span><div className="input-with-suffix"><input type="number" inputMode="numeric" min="5000" step="500" value={form.goalAmount} onChange={(event) => update("goalAmount", event.target.value)} placeholder="Ex. 500 000" /><strong>FCFA</strong></div></label><label className="field"><span>Date limite <small>facultatif</small></span><input type="date" value={form.deadline} onChange={(event) => update("deadline", event.target.value)} /></label></div>
          </div>
          <div className="form-section"><div className="form-section-heading"><span>03</span><div><h2>Une image pour votre page</h2><p>Facultatif, mais utile pour rendre le lien reconnaissable sur WhatsApp.</p></div></div>
            {form.photoDataUrl ? <div className="photo-preview"><img src={form.photoDataUrl} alt="Aperçu de la photo choisie" /><button type="button" onClick={() => update("photoDataUrl", undefined)} aria-label="Supprimer la photo"><X size={17} /></button></div> : <label className="photo-drop"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => handlePhoto(event.target.files?.[0])} /><ImagePlus size={22} /><strong>Ajouter une photo</strong><span>PNG, JPEG ou WebP — 2 Mo maximum</span></label>}
          </div>
          <div className="form-notice"><Info size={17} /><p>Votre lien de collecte sera généré juste après. Vous pourrez le partager facilement sur WhatsApp.</p></div>
          <div className="form-actions"><Button type="button" variant="ghost" onClick={() => setLocation("/dashboard")}>Annuler</Button><Button type="submit" disabled={!canSubmit || createCollection.isPending} className="submit-collection">{createCollection.isPending ? "Création en cours…" : <>Créer ma collecte <ArrowRight size={17} /></>}</Button></div>
          <p className="form-security"><CheckCircle2 size={15} /> Vous restez maître de votre collecte à tout moment.</p>
        </form>
      </main>
    </div>
  );
}
