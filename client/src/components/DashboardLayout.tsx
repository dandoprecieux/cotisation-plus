import { useAuth } from "@/_core/hooks/useAuth";
import { Logo } from "@/components/Logo";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider } from "@/components/ui/sidebar";
import { startLogin } from "@/const";
import { FolderHeart, LogOut, Plus, Settings, type LucideIcon } from "lucide-react";
import { useLocation } from "wouter";
import { DashboardLayoutSkeleton } from "./DashboardLayoutSkeleton";

const menuItems: Array<{ icon: LucideIcon; label: string; path: string }> = [
  { icon: FolderHeart, label: "Mes collectes", path: "/dashboard" },
  { icon: Plus, label: "Nouvelle collecte", path: "/nouvelle-collecte" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { loading, user, logout } = useAuth();
  const [location, setLocation] = useLocation();
  if (loading) return <DashboardLayoutSkeleton />;
  if (!user) return <div className="auth-gate"><Logo /><div><span className="auth-gate-icon"><FolderHeart size={26} /></span><h1>Votre espace organisateur vous attend.</h1><p>Connectez-vous pour créer, partager et suivre vos cotisations communautaires.</p><Button onClick={() => startLogin()}>Se connecter</Button></div></div>;

  const initials = user.name?.split(" ").map((name) => name[0]).slice(0, 2).join("").toUpperCase() || "CO";
  return <SidebarProvider className="dashboard-shell"><Sidebar className="cot-sidebar" collapsible="icon"><SidebarHeader><Logo /></SidebarHeader><SidebarContent><p className="sidebar-label">ORGANISATION</p><SidebarMenu>{menuItems.map((item) => <SidebarMenuItem key={item.path}><SidebarMenuButton isActive={location === item.path} tooltip={item.label} onClick={() => setLocation(item.path)}><item.icon size={18} /><span>{item.label}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu><p className="sidebar-label sidebar-label-secondary">COMPTE</p><SidebarMenu><SidebarMenuItem><SidebarMenuButton isActive={location === "/parametres"} tooltip="Paramètres" onClick={() => setLocation("/parametres")}><Settings size={17} /><span>Paramètres</span></SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarContent><SidebarFooter><div className="sidebar-user"><Avatar><AvatarFallback>{initials}</AvatarFallback></Avatar><div><strong>{user.name || "Organisateur"}</strong><span>{user.email || "Compte Cotisation+"}</span></div><button type="button" title="Se déconnecter" onClick={() => logout()}><LogOut size={16} /></button></div></SidebarFooter></Sidebar><SidebarInset>{children}</SidebarInset></SidebarProvider>;
}
