import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Copy, Download, Edit3, RotateCcw, Share2, Trash2, WalletCards, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

interface ManagedCollection {
  slug: string;
  title: string;
  description: string;
  goalAmount: number;
  deadline?: string | null | undefined;
  status: string;
}

export function CollectionManagementActions({ collection, onExport, onWithdraw }: { collection: ManagedCollection; onExport: () => void; onWithdraw: () => void }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [title, setTitle] = useState(collection.title);
  const [description, setDescription] = useState(collection.description);
  const [goalAmount, setGoalAmount] = useState(String(collection.goalAmount));
  const [deadline, setDeadline] = useState(collection.deadline ? new Date(collection.deadline).toISOString().slice(0, 10) : "");
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ["collections"] }); queryClient.invalidateQueries({ queryKey: ["collection", "detail", collection.slug] }); };
  const update = useMutation({ mutationFn: (data: unknown) => api.updateCollection(collection.slug, data), onSuccess: () => { toast.success("Collecte mise à jour."); setEditing(false); refresh(); }, onError: (error: any) => toast.error(error.message) });
  const updateStatus = useMutation({ mutationFn: (data: { slug: string; status: string }) => api.setCollectionStatus(data.slug, data.status), onSuccess: (data: any) => { toast.success(data.status === "closed" ? "Collecte clôturée : les nouveaux paiements sont désactivés." : "Collecte rouverte."); setConfirmStatus(false); refresh(); }, onError: (error: any) => toast.error(error.message) });
  const remove = useMutation({ mutationFn: (data: unknown) => api.deleteCollection(collection.slug), onSuccess: () => { toast.success("Collecte supprimée."); setConfirmDelete(false); queryClient.invalidateQueries({ queryKey: ["collections"] }); }, onError: (error: any) => toast.error(error.message) });
  const share = async () => {
    const url = `${window.location.origin}/c/${collection.slug}`;
    const shareData = { title: collection.title, text: `Participez à la collecte « ${collection.title} » sur Cotisation+.`, url };
    try {
      if (navigator.share) await navigator.share(shareData);
      else { await navigator.clipboard.writeText(url); toast.success("Lien public copié. Vous pouvez le partager sur WhatsApp."); }
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("Le partage n’a pas pu être ouvert.");
    }
  };
  const copyLink = async () => {
    await navigator.clipboard.writeText(`${window.location.origin}/c/${collection.slug}`);
    toast.success("Lien public copié.");
  };
  const submitEdit = () => update.mutate({ slug: collection.slug, title: title.trim(), description: description.trim(), goalAmount: Number(goalAmount), deadline: deadline ? new Date(`${deadline}T12:00:00`).toISOString() : null });

  return <div className="collection-management-actions" onClick={(event) => event.stopPropagation()}>
    <button type="button" onClick={onExport} title="Exporter les contributions" disabled={update.isPending || remove.isPending}><Download size={15} /> CSV</button>
    <button type="button" onClick={onWithdraw} title="Demander un retrait"><WalletCards size={15} /> Retrait</button>
    <button type="button" onClick={() => setEditing(true)} title="Modifier la collecte"><Edit3 size={15} /> Gérer</button>
    <button type="button" onClick={share} title="Partager la collecte"><Share2 size={15} /> Partager</button>
    <button type="button" className={collection.status === "active" ? "collection-action-close" : "collection-action-reopen"} onClick={() => setConfirmStatus(true)} title={collection.status === "active" ? "Clôturer la collecte" : "Rouvrir la collecte"}>{collection.status === "active" ? <XCircle size={15} /> : <RotateCcw size={15} />}{collection.status === "active" ? "Clôturer" : "Rouvrir"}</button>
    <button type="button" className="collection-action-delete" onClick={() => setConfirmDelete(true)} title="Supprimer une collecte sans mouvement financier"><Trash2 size={15} /> Supprimer</button>

    <Dialog open={editing} onOpenChange={setEditing}><DialogContent><DialogHeader><DialogTitle>Gérer la collecte</DialogTitle><DialogDescription>Modifiez les informations utiles. L’objectif ne peut pas être inférieur aux contributions déjà reçues.</DialogDescription></DialogHeader><div className="collection-edit-form"><Label htmlFor={`title-${collection.slug}`}>Titre</Label><Input id={`title-${collection.slug}`} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} /><Label htmlFor={`description-${collection.slug}`}>Description</Label><Textarea id={`description-${collection.slug}`} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1500} /><Label htmlFor={`goal-${collection.slug}`}>Objectif FCFA</Label><Input id={`goal-${collection.slug}`} type="number" min="1000" value={goalAmount} onChange={(event) => setGoalAmount(event.target.value)} /><Label htmlFor={`deadline-${collection.slug}`}>Date limite</Label><Input id={`deadline-${collection.slug}`} type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} /><button type="button" className="collection-copy-link" onClick={copyLink}><Copy size={15} /> Copier le lien public</button></div><DialogFooter><Button variant="outline" onClick={() => setEditing(false)}>Annuler</Button><Button onClick={submitEdit} disabled={update.isPending || !title.trim() || !description.trim() || Number(goalAmount) < 1000}>{update.isPending ? "Enregistrement…" : "Enregistrer les modifications"}</Button></DialogFooter></DialogContent></Dialog>

    <AlertDialog open={confirmStatus} onOpenChange={setConfirmStatus}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{collection.status === "active" ? "Clôturer cette collecte ?" : "Rouvrir cette collecte ?"}</AlertDialogTitle><AlertDialogDescription>{collection.status === "active" ? "Les nouvelles contributions seront refusées, mais l’historique et les retraits resteront accessibles." : "Les nouvelles contributions pourront à nouveau être reçues si la date limite est encore valide."}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction onClick={() => updateStatus.mutate({ slug: collection.slug, status: collection.status === "active" ? "closed" : "active" })}>{collection.status === "active" ? "Clôturer la collecte" : "Rouvrir la collecte"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>

    <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Supprimer définitivement cette collecte ?</AlertDialogTitle><AlertDialogDescription>Cette action est possible uniquement si aucun paiement, aucune contribution et aucun retrait ne sont liés à la collecte. Dans le cas contraire, clôturez-la pour conserver une traçabilité complète.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Annuler</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => remove.mutate({ slug: collection.slug })}>{remove.isPending ? "Suppression…" : "Supprimer définitivement"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
