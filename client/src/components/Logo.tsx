import { HandHeart } from "lucide-react";
import { useLocation } from "wouter";

export function Logo({ compact = false }: { compact?: boolean }) {
  const [, setLocation] = useLocation();

  return (
    <button className="brand" type="button" onClick={() => setLocation("/")} aria-label="Retour à l’accueil Cotisation+">
      <span className="brand-mark"><HandHeart size={compact ? 16 : 18} strokeWidth={2.3} /></span>
      {!compact && <span>Cotisation<span className="brand-plus">+</span></span>}
    </button>
  );
}
