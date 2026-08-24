import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Head } from "@/components/Head";
import CollectionPage from "@/pages/CollectionPage";
import Dashboard from "@/pages/Dashboard";
import Home from "@/pages/Home";
import NewCollection from "@/pages/NewCollection";
import Settings from "@/pages/Settings";
import AdminDashboard from "@/pages/AdminDashboard";
import ShareExperience from "@/pages/ShareExperience";
import AssociationSubscription from "@/pages/AssociationSubscription";
import WithdrawalPage from "@/pages/WithdrawalPage";
import { LegalNoticePage, PrivacyPage, TermsPage } from "@/pages/LegalPages";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";

function Router() {
  return <Switch>
    <Route path="/" component={Home} />
    <Route path="/dashboard" component={Dashboard} />
    <Route path="/nouvelle-collecte" component={NewCollection} />
    <Route path="/parametres" component={Settings} />
    <Route path="/admin" component={AdminDashboard} />
    <Route path="/partager-avis" component={ShareExperience} />
    <Route path="/association" component={AssociationSubscription} />
    <Route path="/retraits/:slug" component={WithdrawalPage} />
    <Route path="/conditions-generales" component={TermsPage} />
    <Route path="/confidentialite" component={PrivacyPage} />
    <Route path="/mentions-legales" component={LegalNoticePage} />
    <Route path="/c/:slug" component={CollectionPage} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Head /><Toaster richColors position="top-center" /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
