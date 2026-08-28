import { useAuth } from "@/_core/hooks/useAuth";
import { Logo } from "@/components/Logo";
import { MoneyProgress } from "@/components/MoneyProgress";
import { Reveal } from "@/components/Reveal";
import { useQuery } from "@tanstack/react-query";
import { api, type Testimonial } from "@/lib/api";
import { EVENT_LABELS, formatFcfa } from "@shared/collection";
import { PRICING_PLANS } from "@shared/pricing";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarHeart,
  Check,
  ChevronRight,
  CircleDollarSign,
  Flower2,
  Gift,
  HeartHandshake,
  Landmark,
  MessageCircle,
  MessageSquareText,
  Sparkles,
  Star,
  UsersRound,
} from "lucide-react";
import { startLogin } from "@/const";
import { useLocation } from "wouter";

const uses = [
  { type: "obseques", icon: Flower2, caption: "Réunir la famille dans les moments essentiels" },
  { type: "mariage", icon: HeartHandshake, caption: "Partager la joie d’une nouvelle union" },
  { type: "bapteme", icon: Gift, caption: "Célébrer les premiers jours d’un enfant" },
  { type: "dot", icon: Landmark, caption: "Organiser une tradition avec sérénité" },
  { type: "tontine", icon: UsersRound, caption: "Suivre les contributions du groupe" },
] as const;

function useScrollTo(id: string) {
  return () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const scrollToHow = useScrollTo("comment-ca-marche");
  const scrollToPricing = useScrollTo("tarifs");
  const testimonialsQuery = useQuery({ queryKey: ["testimonials"], queryFn: () => api.getPublishedTestimonials() });

  const goToCreation = () => {
    if (isAuthenticated) {
      setLocation("/nouvelle-collecte");
      return;
    }
    startLogin();
  };
  const goToExperience = () => {
    if (isAuthenticated) {
      setLocation("/partager-avis");
      return;
    }
    startLogin();
  };
  const goToAssociation = () => {
    if (isAuthenticated) {
      setLocation("/association");
      return;
    }
    startLogin();
  };

  return (
    <div className="site-shell landing-shell">
      <header className="marketing-header">
        <Logo />
        <nav className="marketing-nav" aria-label="Navigation principale">
          <button type="button" onClick={scrollToHow}>Comment ça marche</button>
          <button type="button" onClick={scrollToPricing}>Tarifs</button>
          <button type="button" onClick={() => (isAuthenticated ? setLocation("/dashboard") : startLogin())}>Se connecter</button>
        </nav>
        <button type="button" className="button button-dark header-cta" onClick={goToCreation}>
          Créer une collecte <ArrowUpRight size={16} />
        </button>
      </header>

      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={14} /> La solidarité, mieux organisée</div>
            <h1>Les cotisations familiales, <em>enfin</em> simples.</h1>
            <p className="hero-lead">
              Créez une collecte pour un événement important, partagez-la sur WhatsApp et suivez chaque contribution, ici et dans la diaspora.
            </p>
            <div className="hero-actions">
              <button type="button" className="button button-coral" onClick={goToCreation}>
                Créer ma collecte <ArrowRight size={18} />
              </button>
              <button type="button" className="text-action" onClick={scrollToHow}>Voir comment ça marche <ChevronRight size={17} /></button>
            </div>
            <div className="hero-proof">
              <span className="proof-avatars"><i>AM</i><i>ND</i><i>SK</i></span>
              <span><strong>Transparent pour tous.</strong> Simple pour l’organisateur.</span>
            </div>
          </div>

          <div className="hero-product" aria-label="Aperçu d’un tableau de suivi de collecte">
            <div className="hero-orb hero-orb-coral" />
            <div className="hero-orb hero-orb-yellow" />
            <div className="collection-preview">
              <div className="preview-topline"><span className="preview-logo"><HeartHandshake size={15} /></span><span>Suivi de collecte</span><button type="button" aria-label="Options">•••</button></div>
              <div className="preview-collection-head">
                <div className="preview-event-icon"><HeartHandshake size={24} /></div>
                <div><p>Famille Ndiaye</p><h2>Mariage de Aïssatou &amp; Mamadou</h2></div>
              </div>
              <div className="preview-progress-card"><span>Collecté à ce jour</span><strong>{formatFcfa(735000)}</strong><MoneyProgress current={735000} goal={1000000} compact /></div>
              <div className="preview-bottom-grid">
                <div><span>Contributeurs</span><strong>42</strong><small><ArrowUpRight size={12} /> + 8 cette semaine</small></div>
                <div className="preview-feed"><span>Dernières contributions</span><p><i>AM</i> Awa M. <strong>25 000</strong></p><p><i>KB</i> Karim B. <strong>15 000</strong></p></div>
              </div>
              <div className="preview-share"><MessageCircle size={15} /> Lien prêt à partager sur WhatsApp <ArrowUpRight size={14} /></div>
            </div>
            <div className="floating-contribution"><span className="floating-icon"><BadgeCheck size={16} /></span><div><small>Nouvelle contribution</small><strong>+ 10 000 FCFA</strong></div></div>
          </div>
        </section>

        <section className="trust-strip" aria-label="Événements pris en charge">
          <span>Conçu pour les moments qui comptent</span>
          <i /> <b>Obsèques</b><i /> <b>Mariages</b><i /> <b>Baptêmes</b><i /> <b>Dots</b><i /> <b>Tontines</b>
        </section>

        <Reveal className="landing-section-reveal"><section id="comment-ca-marche" className="section-shell process-section">
          <div className="section-heading section-heading-split">
            <div><div className="eyebrow eyebrow-coral">Tout devient clair</div><h2>Une collecte prête en <em>2 minutes.</em></h2></div>
            <p>Sans tableur, sans relance perdue dans un groupe. Vous gardez le lien avec votre famille, nous organisons le suivi.</p>
          </div>
          <div className="process-grid">
            <article><span className="step-number">01</span><div className="step-icon"><CalendarHeart /></div><h3>Créez votre collecte</h3><p>Indiquez l’événement, l’objectif et la date importante. La page est prête immédiatement.</p></article>
            <article><span className="step-number">02</span><div className="step-icon"><MessageCircle /></div><h3>Partagez sur WhatsApp</h3><p>Un lien clair à envoyer aux proches, où qu’ils se trouvent dans le monde.</p></article>
            <article><span className="step-number">03</span><div className="step-icon"><CircleDollarSign /></div><h3>Suivez chaque geste</h3><p>Les montants, la progression et la liste des contributeurs restent visibles au même endroit.</p></article>
          </div>
        </section></Reveal>

        <Reveal className="landing-section-reveal"><section className="usage-section">
          <div className="section-shell">
            <div className="use-section-heading"><div className="section-heading narrow-heading"><div className="eyebrow eyebrow-light">À chaque rassemblement sa collecte</div><h2>Un outil qui parle <em>comme vous.</em></h2><p>Des parcours préparés pour les moments importants, avec des mots, une progression et un partage qui restent naturels pour chaque communauté.</p></div><div className="use-section-aside"><span className="use-aside-icon"><HeartHandshake size={19} /></span><div><strong>Une collecte à votre image</strong><small>Choisissez le format qui correspond à votre événement.</small></div></div></div>
            <div className="use-grid">
              {uses.map(({ type, icon: Icon, caption }, index) => (
                <article className={`use-card use-card-${index + 1}`} key={type}>
                  <div className="use-card-top"><span className="use-icon"><Icon size={25} strokeWidth={1.8} /></span><span className="use-index">0{index + 1}</span></div>
                  <div className="use-card-copy"><p>{EVENT_LABELS[type]}</p><h3>{caption}</h3></div><div className="use-card-footer"><span>Créer cette collecte</span><span className="use-arrow"><ArrowUpRight size={17} /></span></div>
                </article>
              ))}
              <article className="use-card use-card-plus"><div className="use-card-top"><span className="use-icon"><UsersRound size={25} strokeWidth={1.8} /></span><span className="use-index">+</span></div><div className="use-card-copy"><p>Et bien plus</p><h3>Pour tous les élans de votre communauté.</h3></div><div className="use-card-footer"><span>Découvrir Cotisation+</span><span className="use-arrow"><ArrowUpRight size={17} /></span></div></article>
            </div>
          </div>
        </section></Reveal>

        <Reveal className="landing-section-reveal"><section className="section-shell transparency-section">
          <div className="transparency-visual"><div className="visual-pattern" /><div className="dashboard-mini"><div><span>TRANSPARENCE</span><strong>Tout le monde sait où en est la collecte.</strong></div><div className="mini-row"><i>1</i><p>Montant collecté <b>735 000 FCFA</b></p></div><div className="mini-row"><i>2</i><p>Contributeurs <b>42 personnes</b></p></div><div className="mini-row"><i>3</i><p>Export trésorier <b>CSV en un clic</b></p></div></div></div>
          <div className="transparency-copy"><div className="eyebrow eyebrow-coral">De la confiance, pas des calculs</div><h2>Un suivi que toute la famille peut comprendre.</h2><p>Votre tableau de bord réunit chaque collecte, chaque contribution et votre avancée vers l’objectif. L’export est prêt pour la personne qui tient les comptes.</p><div className="feature-lines"><span><Check size={17} /> Total actualisé en temps réel</span><span><Check size={17} /> Liste claire des contributeurs</span><span><Check size={17} /> Export CSV pour le trésorier</span></div><button type="button" className="text-action text-action-dark" onClick={goToCreation}>Découvrir Cotisation+ <ArrowRight size={17} /></button></div>
        </section></Reveal>

        <Reveal className="landing-section-reveal"><section id="tarifs" className="pricing-section">
          <div className="section-shell">
            <div className="pricing-intro"><div className="eyebrow eyebrow-coral">Des prix qui restent simples</div><h2>Choisissez le rythme de votre communauté.</h2><p>Commencez pour un événement, ou équipez votre association pour toute l’année.</p></div>
            <div className="pricing-grid">
              <article className="price-card"><span className="plan-tag">Pour la famille</span><h3>{PRICING_PLANS.free.name}</h3><p className="price"><strong>{PRICING_PLANS.free.monthlyPrice}</strong><span>FCFA / mois</span></p><p className="price-description">Pour organiser une collecte ponctuelle avec vos proches.</p><ul><li><Check size={16} /> Création de collectes</li><li><Check size={16} /> Partage WhatsApp</li><li><Check size={16} /> Suivi des contributions</li><li><Check size={16} /> <strong>{PRICING_PLANS.free.collectionCommissionPercent} %</strong> de commission sur les montants collectés</li></ul><button type="button" className="button button-outline" onClick={goToCreation}>Créer ma collecte</button></article>
              <article className="price-card price-card-featured"><span className="popular-tag">Le choix des associations</span><span className="plan-tag">Pour les collectifs</span><h3>{PRICING_PLANS.association.name}</h3><p className="price"><strong>{PRICING_PLANS.association.monthlyPrice.toLocaleString("fr-FR")}</strong><span>FCFA / mois</span></p><p className="price-description">Pour les tontines et associations qui organisent plusieurs collectes.</p><ul><li><Check size={16} /> Tout ce qui est inclus dans Gratuit</li><li><Check size={16} /> Collectes illimitées</li><li><Check size={16} /> Historique multi-événements</li><li><Check size={16} /> <strong>{PRICING_PLANS.association.collectionCommissionPercent} %</strong> de commission</li></ul><button type="button" className="button button-coral" onClick={goToAssociation}>Passer à Association <ArrowRight size={17} /></button></article>
            </div>
          </div>
        </section></Reveal>

        <Reveal className="landing-section-reveal"><section className="testimonials-section"><div className="section-shell"><div className="testimonials-heading"><div><div className="eyebrow eyebrow-coral">Retours de la communauté</div><h2>Des avis qui viennent de vraies expériences.</h2><p>Chaque retour affiché provient d’un organisateur et passe par une vérification avant publication.</p></div><button type="button" className="text-action text-action-dark" onClick={goToExperience}>Partager mon expérience <ArrowRight size={17} /></button></div>{testimonialsQuery.isLoading ? <div className="testimonials-loading"><span /><span /><span /></div> : testimonialsQuery.data?.length ? <div className="testimonials-grid">{testimonialsQuery.data.map((testimonial: Testimonial) => <article className="testimonial-card" key={testimonial.id}><div className="testimonial-stars" aria-label={`${testimonial.rating} étoiles sur 5`}>{Array.from({ length: testimonial.rating }).map((_, index) => <Star key={index} size={15} fill="currentColor" />)}</div><p>“{testimonial.message}”</p><footer><span className="testimonial-avatar">CO</span><div><strong>Organisateur vérifié</strong><small>Retour modéré</small></div></footer></article>)}</div> : <div className="testimonials-empty"><MessageSquareText size={24} /><div><h3>Votre retour peut être le premier.</h3><p>Partagez votre expérience après avoir organisé une collecte. Aucun avis n’est inventé ni affiché sans vérification.</p></div><button type="button" className="button button-outline" onClick={goToExperience}>Donner mon avis</button></div>}</div></section></Reveal>

        <Reveal className="landing-section-reveal"><section className="cta-section section-shell"><div><span className="cta-stamp"><HeartHandshake size={20} /></span><h2>La prochaine collecte peut commencer maintenant.</h2><p>Donnez à votre famille un endroit simple pour se mobiliser.</p></div><button type="button" className="button button-light" onClick={goToCreation}>Créer une collecte gratuite <ArrowRight size={18} /></button></section></Reveal>
      </main>

      <footer className="site-footer"><div className="footer-brand"><Logo /><p>La plateforme pensée pour les solidarités qui rassemblent.</p></div><nav aria-label="Informations légales"><button type="button" onClick={() => setLocation("/conditions-generales")}>CGU</button><button type="button" onClick={() => setLocation("/confidentialite")}>Confidentialité</button><button type="button" onClick={() => setLocation("/mentions-legales")}>Mentions légales</button><a href="mailto:bonjour@cotisationplus.fr">Support</a></nav><span>© 2026 Cotisation+</span></footer>
    </div>
  );
}
