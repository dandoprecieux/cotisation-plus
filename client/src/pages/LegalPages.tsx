import { Logo } from "@/components/Logo";
import { useDocumentTitle } from "@/components/Head";
import { ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

type LegalKind = "terms" | "privacy" | "legal";

const legalContent: Record<LegalKind, { title: string; eyebrow: string; intro: string; sections: { title: string; body: string }[] }> = {
  terms: {
    eyebrow: "Cadre d’utilisation",
    title: "Conditions générales d’utilisation",
    intro: "Ces conditions encadrent l’accès à Cotisation+ et l’usage des espaces de collecte par les organisateurs et les contributeurs.",
    sections: [
      { title: "Objet du service", body: "Cotisation+ propose un espace numérique permettant de créer, partager et suivre des collectes communautaires. L’organisateur demeure responsable de l’exactitude des informations publiées, du motif de la collecte et de la bonne communication avec sa communauté." },
      { title: "Compte organisateur", body: "La création et la gestion d’une collecte nécessitent une connexion organisateur. Chaque organisateur s’engage à protéger son accès, à ne pas usurper l’identité d’un tiers et à utiliser le service dans un cadre licite." },
      { title: "Contributions et transparence", body: "Les montants, messages et informations de contribution saisis sur une page de collecte sont destinés au suivi de l’événement concerné. L’organisateur peut contrôler certaines informations visibles sur la page publique depuis ses paramètres." },
      { title: "Utilisations interdites", body: "Il est interdit d’utiliser Cotisation+ pour une collecte trompeuse, une fraude, du harcèlement, une activité illicite ou toute présentation susceptible d’induire les contributeurs en erreur. Une collecte peut être suspendue en cas de signalement sérieux ou de non-respect de ces règles." },
      { title: "Évolution du service", body: "Cotisation+ peut faire évoluer ses fonctionnalités, notamment l’intégration de prestataires de paiement. Les conditions applicables à un paiement seront précisées avant toute activation effective de ce service." },
    ],
  },
  privacy: {
    eyebrow: "Vie privée",
    title: "Politique de confidentialité",
    intro: "Cette politique explique quelles données sont utilisées pour faire fonctionner les collectes et les espaces organisateurs de Cotisation+.",
    sections: [
      { title: "Données traitées", body: "Le service traite les informations de compte organisateur, les informations de collecte, les noms, montants et messages fournis lors d’une contribution, ainsi que les préférences de visibilité choisies par l’organisateur." },
      { title: "Finalités", body: "Ces données sont utilisées pour créer les pages de collecte, afficher le suivi demandé par la communauté, permettre l’export pour le trésorier, prévenir les abus et maintenir la sécurité du service." },
      { title: "Visibilité des contributions", body: "L’organisateur choisit, depuis ses paramètres, si la liste des contributeurs et leurs messages peuvent être visibles sur les pages publiques de ses collectes. Les montants restent associés au suivi de la collecte concernée." },
      { title: "Conservation et sécurité", body: "Les données sont conservées le temps nécessaire au fonctionnement du service, au suivi des collectes et au respect des obligations applicables. Des mesures techniques et organisationnelles sont mises en œuvre pour limiter les accès non autorisés." },
      { title: "Vos demandes", body: "Pour toute demande relative à vos données ou à une collecte, contactez Cotisation+ à l’adresse indiquée dans les mentions légales. Les modalités opérationnelles seront adaptées au pays d’exploitation du service." },
    ],
  },
  legal: {
    eyebrow: "Informations éditeur",
    title: "Mentions légales",
    intro: "Les informations ci-dessous identifient l’éditeur de Cotisation+ et les modalités de contact du service.",
    sections: [
      { title: "Éditeur du service", body: "Cotisation+. Avant ouverture publique, renseignez ici la dénomination sociale, la forme juridique, l’adresse du siège, le registre d’immatriculation applicable et le nom du responsable de publication." },
      { title: "Contact", body: "Pour les demandes liées au service : bonjour@cotisationplus.fr. Cette adresse devra être confirmée ou remplacée par l’adresse de support opérationnelle avant la mise en production publique." },
      { title: "Hébergement", body: "Le service est hébergé sur l’infrastructure de déploiement configurée pour Cotisation+. Les coordonnées exactes de l’hébergeur et les informations de contact associées doivent être consignées ici avant l’ouverture publique." },
      { title: "Propriété intellectuelle", body: "Les éléments de marque, les interfaces, les contenus originaux et les composants du service sont protégés. Toute reproduction ou réutilisation non autorisée est interdite, sauf accord écrit de l’éditeur ou disposition légale contraire." },
    ],
  },
};

function LegalLayout({ kind }: { kind: LegalKind }) {
  const [, setLocation] = useLocation();
  const content = legalContent[kind];
  useDocumentTitle(content.title);
  return <div className="legal-page"><header className="legal-header"><Logo /><button type="button" onClick={() => setLocation("/")}><ArrowLeft size={16} /> Retour à l’accueil</button></header><main className="legal-main"><p className="dashboard-kicker">{content.eyebrow}</p><h1>{content.title}</h1><p className="legal-intro">{content.intro}</p><div className="legal-notice">Document de travail à finaliser avec les informations de l’éditeur et une revue juridique adaptée au pays de lancement avant publication publique.</div><div className="legal-content">{content.sections.map((section) => <section key={section.title}><h2>{section.title}</h2><p>{section.body}</p></section>)}</div></main><footer className="legal-footer"><span>© 2026 Cotisation+</span><div><button onClick={() => setLocation("/conditions-generales")}>CGU</button><button onClick={() => setLocation("/confidentialite")}>Confidentialité</button><button onClick={() => setLocation("/mentions-legales")}>Mentions légales</button></div></footer></div>;
}

export function TermsPage() { return <LegalLayout kind="terms" />; }
export function PrivacyPage() { return <LegalLayout kind="privacy" />; }
export function LegalNoticePage() { return <LegalLayout kind="legal" />; }
