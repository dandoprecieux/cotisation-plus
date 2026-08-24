import { Logo } from "@/components/Logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Bell, ChevronDown, CircleHelp, ClipboardList, HeartHandshake, LayoutDashboard, LogOut, MessageSquareQuote, Send } from "lucide-react";
import type { ReactNode } from "react";

export type AdminSection = "overview" | "collections" | "contributions" | "withdrawals" | "testimonials";

const navigation: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Vue d’ensemble", icon: LayoutDashboard },
  { id: "collections", label: "Collectes", icon: ClipboardList },
  { id: "contributions", label: "Contributions", icon: HeartHandshake },
  { id: "withdrawals", label: "Retraits", icon: Send },
  { id: "testimonials", label: "Avis à modérer", icon: MessageSquareQuote },
];

export default function AdminLayout({ children, active, onNavigate, user, onLogout, onReviewAlerts, periodLabel, onCyclePeriod }: { children: ReactNode; active: AdminSection; onNavigate: (section: AdminSection) => void; user: { name?: string | null; email?: string | null }; onLogout: () => void; onReviewAlerts: () => void; periodLabel: string; onCyclePeriod: () => void }) {
  const initials = (user.name || "AD").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  return <div className="admin-shell"><aside className="admin-sidebar"><div className="admin-brand"><Logo /><span>Console admin</span></div><nav className="admin-nav" aria-label="Navigation administration"><p>GESTION</p>{navigation.map((item) => <button key={item.id} type="button" onClick={() => onNavigate(item.id)} className={active === item.id ? "admin-nav-active" : ""}><item.icon size={17} /><span>{item.label}</span>{item.id === "testimonials" && <i>à revoir</i>}</button>)}<p className="admin-nav-group">SYSTÈME</p><div className="admin-nav-info">Les indicateurs, utilisateurs et paramètres sont pilotés depuis la vue d’ensemble.</div></nav><div className="admin-sidebar-footer"><span className="admin-help"><CircleHelp size={16} /> Centre d’aide bientôt disponible</span><div className="admin-user"><Avatar><AvatarFallback>{initials}</AvatarFallback></Avatar><div><strong>{user.name || "Administrateur"}</strong><span>{user.email || "Compte Cotisation+"}</span></div><button type="button" title="Se déconnecter" onClick={onLogout}><LogOut size={15} /></button></div></div></aside><main className="admin-main"><header className="admin-topbar"><div className="admin-breadcrumb"><span>Administration</span><ChevronDown size={14} /><b>{navigation.find((item) => item.id === active)?.label}</b></div><div className="admin-topbar-actions"><button type="button" title="Voir les avis à modérer" onClick={onReviewAlerts}><Bell size={18} /><i /></button><button type="button" className="admin-period" onClick={onCyclePeriod} title="Changer de période d’analyse"><span>{periodLabel}</span><ChevronDown size={15} /></button></div></header>{children}</main></div>;
}
