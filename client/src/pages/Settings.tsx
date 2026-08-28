import { useAuth } from "@/_core/hooks/useAuth";
import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Eye, MessageSquareText, Save, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function Settings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({ queryKey: ["settings"], queryFn: () => api.getSettings() });
  const updateSettings = useMutation({
    mutationFn: (data: unknown) => api.updateSettings(data),
    onSuccess: () => {
      toast.success("Vos préférences de visibilité ont été enregistrées.");
      queryClient.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (error: any) => toast.error(error.message || "Impossible d'enregistrer les préférences."),
  });
  const [showContributorList, setShowContributorList] = useState(true);
  const [showContributionMessages, setShowContributionMessages] = useState(true);

  useEffect(() => {
    if (!settingsQuery.data) return;
    setShowContributorList(settingsQuery.data.showContributorList);
    setShowContributionMessages(settingsQuery.data.showContributionMessages);
  }, [settingsQuery.data]);

  const save = () => updateSettings.mutate({ showContributorList, showContributionMessages });

  return <DashboardLayout>
    <div className="settings-page dashboard-page">
      <div className="dashboard-heading"><div><p className="dashboard-kicker">Compte & visibilité</p><h1>Paramètres de votre espace.</h1><p>Gérez les informations visibles par les personnes qui consultent vos collectes.</p></div><Button className="dashboard-create" onClick={save} disabled={settingsQuery.isLoading || updateSettings.isPending}><Save size={17} /> {updateSettings.isPending ? "Enregistrement…" : "Enregistrer"}</Button></div>

      <div className="settings-grid">
        <section className="settings-card settings-profile"><div className="settings-card-icon"><UserRound size={20} /></div><div><p className="dashboard-kicker">Profil organisateur</p><h2>{user?.name || "Organisateur"}</h2><p>{user?.email || "Compte Cotisation+"}</p></div><span className="settings-readonly">Géré par votre compte</span></section>

        <section className="settings-card settings-visibility"><div className="settings-section-heading"><div><div className="settings-card-icon"><Eye size={20} /></div><div><p className="dashboard-kicker">Visibilité publique</p><h2>Ce que votre communauté peut voir</h2><p>Ces réglages s’appliquent à toutes vos pages de collecte publiques.</p></div></div><ShieldCheck size={23} /></div><div className="settings-option"><div><strong>Afficher la liste des contributeurs</strong><span>Le nom des personnes ayant participé peut apparaître sur la page de collecte.</span></div><Switch checked={showContributorList} onCheckedChange={setShowContributorList} aria-label="Afficher la liste des contributeurs" /></div><div className={`settings-option ${!showContributorList ? "settings-option-muted" : ""}`}><div><strong>Afficher les messages de soutien</strong><span>Les messages laissés lors d’une contribution sont visibles avec la liste des participants.</span></div><Switch checked={showContributionMessages} onCheckedChange={setShowContributionMessages} disabled={!showContributorList} aria-label="Afficher les messages de soutien" /></div></section>

        <section className="settings-card settings-help"><MessageSquareText size={20} /><div><h2>Besoin d’aide pour une collecte ?</h2><p>Le tableau de bord garde vos pages, vos contributions et l’export trésorier au même endroit.</p></div><a href="mailto:bonjour@cotisationplus.fr?subject=Question%20sur%20Cotisation%2B">Contacter le support</a></section>
      </div>
    </div>
  </DashboardLayout>;
}
