import DashboardLayout from "@/components/DashboardLayout";
import { CollectionManagementActions } from "@/components/CollectionManagementActions";
import { MoneyProgress } from "@/components/MoneyProgress";
import { Button } from "@/components/ui/button";
import { EVENT_LABELS, formatFcfa, type EventType } from "@shared/collection";
import { contributionsToCsv } from "@shared/exportCsv";
import { ArrowRight, CalendarClock, Download, ExternalLink, FolderHeart, Plus, Target, TrendingUp, UsersRound, WalletCards } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";

function downloadCsv(content: string, title: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8;" }));
  link.download = `cotisation-${title.toLowerCase().replace(/[^a-z0-9]+/gi, "-") || "export"}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const collectionsQuery = useQuery({ queryKey: ["collections"], queryFn: () => api.myCollections() });
  const subscriptionQuery = useQuery({ queryKey: ["subscriptions"], queryFn: () => api.getMySubscriptions() });
  const [exportSlug, setExportSlug] = useState<string | null>(null);
  const [detailSlug, setDetailSlug] = useState<string | null>(null);
  const exportQuery = useQuery({ queryKey: ["collection", "detail", exportSlug], queryFn: () => api.getCollectionBySlug(exportSlug!), enabled: Boolean(exportSlug) });
  const detailQuery = useQuery({ queryKey: ["collection", "detail", detailSlug], queryFn: () => api.getCollectionBySlug(detailSlug!), enabled: Boolean(detailSlug) });

  useEffect(() => {
    if (!exportSlug || !exportQuery.data) return;
    downloadCsv(contributionsToCsv((exportQuery.data.contributions ?? []) as any[]), exportQuery.data.title);
    toast.success("L’export CSV est prêt pour votre trésorier.");
    setExportSlug(null);
  }, [exportSlug, exportQuery.data]);

  const collections = collectionsQuery.data ?? [];
  const totalCollected = useMemo(() => collections.reduce((total, collection) => total + collection.totalCollected, 0), [collections]);
  const totalContributors = useMemo(() => collections.reduce((total, collection) => total + collection.contributorCount, 0), [collections]);
  const totalGoal = useMemo(() => collections.reduce((total, collection) => total + collection.goalAmount, 0), [collections]);
  const activeCollections = useMemo(() => collections.filter((collection) => collection.status === "active"), [collections]);
  const overallProgress = totalGoal ? Math.min(100, Math.round((totalCollected / totalGoal) * 100)) : 0;
  const upcomingDeadlineCount = useMemo(() => {
    const inSevenDays = Date.now() + 7 * 24 * 60 * 60 * 1000;
    return activeCollections.filter((collection) => collection.deadline && new Date(collection.deadline).getTime() <= inSevenDays && new Date(collection.deadline).getTime() >= Date.now()).length;
  }, [activeCollections]);

  useEffect(() => {
    if (collections.length > 0 && !detailSlug) setDetailSlug(collections[0].slug);
  }, [collections, detailSlug]);

  return <DashboardLayout>
    <div className="dashboard-page">
      <div className="dashboard-heading"><div><p className="dashboard-kicker">Centre de pilotage</p><h1>Gardez chaque collecte sous contrôle.</h1><p>Les indicateurs, les échéances et vos actions prioritaires sont réunis au même endroit.</p></div><Button className="dashboard-create" onClick={() => setLocation("/nouvelle-collecte")}><Plus size={17} /> Nouvelle collecte</Button></div>

      <div className="metric-grid metric-grid-pro"><article className="metric-card metric-highlight"><span><TrendingUp size={14} /> Montant collecté</span><strong>{formatFcfa(totalCollected)}</strong><small>sur l’ensemble de vos collectes</small></article><article className="metric-card"><span><Target size={14} /> Progression globale</span><strong>{overallProgress} %</strong><small>{formatFcfa(totalGoal)} d’objectifs cumulés</small></article><article className="metric-card"><span><FolderHeart size={14} /> Collectes actives</span><strong>{activeCollections.length}</strong><small>événement{activeCollections.length > 1 ? "s" : ""} actuellement suivi{activeCollections.length > 1 ? "s" : ""}</small></article><article className="metric-card"><span><UsersRound size={14} /> Contributions reçues</span><strong>{totalContributors}</strong><small>gestes de solidarité enregistrés</small></article></div>

      <section className="dashboard-command-center"><div className="command-center-copy"><p className="dashboard-kicker">À faire maintenant</p><h2>{collections.length ? "Vos prochains gestes de gestion" : "Démarrez votre première collecte"}</h2><p>{collections.length ? `${upcomingDeadlineCount ? `${upcomingDeadlineCount} échéance${upcomingDeadlineCount > 1 ? "s" : ""} approche${upcomingDeadlineCount > 1 ? "nt" : ""} cette semaine. ` : "Vos échéances sont à jour. "}Sélectionnez une collecte, suivez les contributions ou préparez l’export du trésorier.` : "Créez une page claire, partagez-la dans votre groupe puis retrouvez les contributions sans tableur."}</p><p className="dashboard-plan-status">{subscriptionQuery.data?.isActive ? <>Offre <strong>Association active</strong> jusqu’au {subscriptionQuery.data.activeEndsAt ?? subscriptionQuery.data.endsAt ? new Date(subscriptionQuery.data.activeEndsAt ?? subscriptionQuery.data.endsAt!).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "votre prochaine échéance"}</> : <>Offre actuelle : <strong>Gratuit · 3 % de commission</strong></>}</p></div><div className="command-center-actions"><button type="button" onClick={() => setLocation("/nouvelle-collecte")}><Plus size={17} /><span>Créer une collecte</span></button><button type="button" onClick={() => setLocation("/association")}><TrendingUp size={17} /><span>{subscriptionQuery.data?.isActive ? "Gérer Association" : "Passer à Association"}</span></button>{collections.length > 0 && <button type="button" onClick={() => document.getElementById("mes-collectes")?.scrollIntoView({ behavior: "smooth", block: "start" })}><CalendarClock size={17} /><span>Voir mes collectes</span></button>}</div></section>

      <div className="dashboard-list-head" id="mes-collectes"><div><h2>Mes collectes</h2><p>{collections.length ? "Gérez et partagez chaque événement depuis ici." : "Créez votre première page de cotisation."}</p></div>{collections.length > 0 && <span>{collections.length} collecte{collections.length > 1 ? "s" : ""}</span>}</div>
      {collectionsQuery.isLoading ? <div className="dashboard-empty"><FolderHeart size={32} /><h2>Chargement de vos collectes…</h2></div> : collections.length === 0 ? <div className="dashboard-empty"><div className="empty-icon"><FolderHeart size={29} /></div><h2>Votre prochaine collecte commence ici.</h2><p>Préparez une page claire, partagez-la dans votre groupe et retrouvez chaque contribution sans tableur.</p><Button onClick={() => setLocation("/nouvelle-collecte")}>Créer une collecte <ArrowRight size={16} /></Button></div> : <><div className="collection-admin-grid">{collections.map((collection) => <article className={`admin-collection-card ${detailSlug === collection.slug ? "admin-collection-selected" : ""}`} key={collection.id} onClick={() => setDetailSlug(collection.slug)}><div className="admin-card-top"><span className="event-pill">{collection.eventType === "autre" && collection.customEventType ? collection.customEventType : EVENT_LABELS[collection.eventType as EventType]}</span><button type="button" onClick={(event) => { event.stopPropagation(); setLocation(`/c/${collection.slug}`); }} title="Voir la page publique"><ExternalLink size={17} /></button></div><h3>{collection.title}</h3><p className="admin-card-description">{collection.description}</p><MoneyProgress current={collection.totalCollected} goal={collection.goalAmount} /><div className="admin-card-footer"><span><UsersRound size={16} /> {collection.contributorCount} contribution{collection.contributorCount > 1 ? "s" : ""}</span><CollectionManagementActions collection={collection} onExport={() => setExportSlug(collection.slug)} onWithdraw={() => setLocation(`/retraits/${collection.slug}`)} /></div></article>)}</div><section className="contributor-ledger"><div className="ledger-heading"><div><p className="dashboard-kicker">Suivi détaillé</p><h2>Contributeurs et montants</h2><p>Une lecture prête pour la personne qui tient les comptes.</p></div><select aria-label="Choisir une collecte" value={detailSlug ?? ""} onChange={(event) => setDetailSlug(event.target.value)}>{collections.map((collection) => <option value={collection.slug} key={collection.id}>{collection.title}</option>)}</select></div>{detailQuery.isLoading ? <p className="ledger-status">Chargement des contributions…</p> : detailQuery.data?.contributions?.length ? <div className="ledger-table"><div className="ledger-row ledger-header"><span>Contributeur</span><span>Message</span><span>Montant</span><span>Date</span></div>{detailQuery.data?.contributions?.map((contribution) => <div className="ledger-row" key={contribution.id}><span><i>{contribution.contributorName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</i>{contribution.contributorName}</span><span>{contribution.message || "—"}</span><strong>{formatFcfa(contribution.amount)}</strong><time>{new Date(contribution.createdAt).toLocaleDateString("fr-FR")}</time></div>)}</div> : <p className="ledger-status">Aucune contribution enregistrée pour cette collecte pour le moment.</p>}</section></>}
    </div>
  </DashboardLayout>;
}
