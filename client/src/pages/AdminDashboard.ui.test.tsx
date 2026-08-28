import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  setLocation: vi.fn(),
  logout: vi.fn(),
  user: { id: 1, name: "Admin Cotisation", email: "admin@cotisationplus.fr", role: "admin" as "admin" | "user" },
  overview: { userCount: 12, collectionCount: 5, activeCollectionCount: 3, contributionCount: 21, collectedVolume: 425000, pendingTestimonialCount: 2 },
  analytics: { period: "30d", revenueEstimate: 12750, volume: 425000, orders: 21, collectionsCreated: 3, averageOrder: 20238, changes: { revenueEstimate: 7, volume: 7, orders: 5 }, series: [{ label: "01 août", volume: 80000, orders: 3 }, { label: "12 août", volume: 120000, orders: 6 }, { label: "14 août", volume: 225000, orders: 12 }], currentMonth: { volume: 425000, orders: 21 }, yearToDate: { volume: 735000, orders: 42 } },
  collections: [{ id: 1, title: "Mariage Ndiaye", eventType: "mariage", customEventType: null, goalAmount: 500000, totalCollected: 320000, createdAt: new Date(), organizerName: "Awa Ndiaye", organizerEmail: "awa@example.com", status: "active" }],
  withdrawals: [] as any[],
  destinations: [] as any[],
  initiateWithdrawal: vi.fn(),
  verifyDestination: vi.fn(),
}));

vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user, loading: false, logout: mocks.logout }) }));
vi.mock("@/components/AdminLayout", () => ({ default: ({ children, onNavigate, onReviewAlerts, onCyclePeriod }: any) => <main><button type="button" onClick={() => onNavigate("collections")}>Collectes</button><button type="button" onClick={() => onNavigate("contributions")}>Contributions</button><button type="button" onClick={() => onNavigate("withdrawals")}>Retraits</button><button type="button" onClick={() => onNavigate("testimonials")}>Avis à modérer</button><button type="button" onClick={onReviewAlerts}>Alertes</button><button type="button" onClick={onCyclePeriod}>Changer période</button>{children}</main> }));
vi.mock("@/components/Logo", () => ({ Logo: () => <span>Cotisation+</span> }));
vi.mock("@/components/ui/button", () => ({ Button: ({ children, onClick }: any) => <button type="button" onClick={onClick}>{children}</button>, buttonVariants: () => "" }));
vi.mock("@/lib/api", () => ({
  api: {
    adminOverview: { useQuery: () => ({ data: mocks.overview, isLoading: false }) },
    adminAnalytics: { useQuery: () => ({ data: mocks.analytics, isLoading: false }) },
    adminCollections: { useQuery: () => ({ data: mocks.collections, isLoading: false }) },
    adminRecentContributions: { useQuery: () => ({ data: [], isLoading: false }) },
    adminPendingTestimonials: { useQuery: () => ({ data: [], isLoading: false }) },
    adminWithdrawals: { useQuery: () => ({ data: mocks.withdrawals, isLoading: false }) },
    adminMobileMoneyDestinations: { useQuery: () => ({ data: mocks.destinations, isLoading: false }) },
    adminInitiateWithdrawal: { useMutation: () => ({ isPending: false, mutate: mocks.initiateWithdrawal }) },
    adminVerifyMobileMoney: { useMutation: () => ({ isPending: false, mutate: mocks.verifyDestination }) },
  },
  useQuery: () => ({ data: mocks.overview, isLoading: false }),
  useMutation: () => ({ isPending: false, mutate: vi.fn() }),
}));
vi.mock("@/const", () => ({ startLogin: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/admin", mocks.setLocation] }));

import AdminDashboard from "./AdminDashboard";

afterEach(() => { cleanup(); window.history.replaceState({}, "", "/admin"); mocks.user = { id: 1, name: "Admin Cotisation", email: "admin@cotisationplus.fr", role: "admin" }; mocks.analytics = { period: "30d", revenueEstimate: 12750, volume: 425000, orders: 21, collectionsCreated: 3, averageOrder: 20238, changes: { revenueEstimate: 7, volume: 7, orders: 5 }, series: [{ label: "01 août", volume: 80000, orders: 3 }, { label: "12 août", volume: 120000, orders: 6 }, { label: "14 août", volume: 225000, orders: 12 }], currentMonth: { volume: 425000, orders: 21 }, yearToDate: { volume: 735000, orders: 42 } }; mocks.collections = [{ id: 1, title: "Mariage Ndiaye", eventType: "mariage", customEventType: null, goalAmount: 500000, totalCollected: 320000, createdAt: new Date(), organizerName: "Awa Ndiaye", organizerEmail: "awa@example.com", status: "active" }]; mocks.withdrawals = []; mocks.destinations = []; mocks.initiateWithdrawal.mockReset(); mocks.verifyDestination.mockReset(); mocks.setLocation.mockClear(); });

describe("console administrateur", () => {
  it("affiche les indicateurs réels et permet de rejoindre la supervision des collectes", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard />);
    expect(screen.getAllByText((content) => content.includes("425") && content.includes("FCFA")).length).toBeGreaterThan(0);
    expect(screen.getByText("Actions administratives")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Collectes" }));
    expect(screen.getByText("Toutes les collectes récentes")).toBeTruthy();
    expect(screen.getByText("Mariage Ndiaye")).toBeTruthy();
  });

  it("met à jour la période d'analyse de la courbe", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard />);
    await user.click(screen.getByRole("button", { name: "7 jours" }));
    expect(screen.getByText((content) => content.includes("7 derniers jours"))).toBeTruthy();
  });

  it("navigue vers les avis lorsque la cloche est activée depuis l'en-tête", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard />);
    await user.click(screen.getByRole("button", { name: "Alertes" }));
    expect(screen.getByText("Retours soumis par les organisateurs")).toBeTruthy();
  });

  it("change de période depuis le bouton de l'en-tête", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard />);
    await user.click(screen.getByRole("button", { name: "Changer période" }));
    expect(screen.getAllByText((content) => content.includes("Cette année")).length).toBeGreaterThan(0);
  });

  it("affiche une infobulle lorsque la souris passe sur la courbe de ventes", () => {
    render(<AdminDashboard />);
    const chart = screen.getByRole("img", { name: /Courbe des ventes/ });
    Object.defineProperty(chart, "getBoundingClientRect", { value: () => ({ left: 0, width: 300 }) });
    fireEvent.pointerMove(chart, { clientX: 150 });
    expect(screen.getAllByText("12 août").length).toBeGreaterThan(1);
    expect(screen.getAllByText((content) => content.includes("120") && content.includes("FCFA")).length).toBeGreaterThan(0);
  });

  it("refuse l'accès à un compte organisateur non administrateur", () => {
    mocks.user = { id: 2, name: "Organisateur", email: "organisateur@example.com", role: "user" };
    render(<AdminDashboard />);
    expect(screen.getByText("Cette console est réservée aux administrateurs.")).toBeTruthy();
  });

  it("affiche les états vides des contributions et des avis à modérer", async () => {
    const user = userEvent.setup();
    render(<AdminDashboard />);
    await user.click(screen.getByRole("button", { name: "Contributions" }));
    expect(screen.getByText("Aucune contribution enregistrée.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Avis à modérer" }));
    expect(screen.getByText("Aucun avis en attente de modération.")).toBeTruthy();
  });

  it("affiche l'état vide des collectes lorsque le registre ne contient aucun élément", async () => {
    mocks.collections = [];
    const user = userEvent.setup();
    render(<AdminDashboard />);
    await user.click(screen.getByRole("button", { name: "Collectes" }));
    expect(screen.getByText("Aucune collecte enregistrée.")).toBeTruthy();
  });

  it("conserve une vue financière lisible lorsqu'aucune vente n'est enregistrée sur la période", () => {
    mocks.analytics = { period: "30d", revenueEstimate: 0, volume: 0, orders: 0, collectionsCreated: 0, averageOrder: 0, changes: { revenueEstimate: 0, volume: 0, orders: 0 }, series: [], currentMonth: { volume: 0, orders: 0 }, yearToDate: { volume: 0, orders: 0 } };
    render(<AdminDashboard />);
    expect(screen.getByText("Suivi des ventes collectées")).toBeTruthy();
    expect(screen.getAllByText("0 FCFA").length).toBeGreaterThan(0);
  });

  it("confirme l'envoi d'un payout via une boîte de dialogue applicative", async () => {
    mocks.withdrawals = [{ id: 9, collectionTitle: "Mariage Ndiaye", organizerName: "Awa Ndiaye", organizerEmail: "awa@example.com", provider: "MTN_MOMO_CIV", destinationPhoneNumber: "2250503456789", country: "CIV", amount: 10000, currency: "XOF", status: "pending_review", destinationStatus: "verified", failureMessage: null }];
    const user = userEvent.setup();
    render(<AdminDashboard />);
    await user.click(screen.getByRole("button", { name: "Retraits" }));
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(screen.getByRole("heading", { name: "Envoyer ce payout Mobile Money ?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Confirmer l'envoi" }));
    expect(mocks.initiateWithdrawal).toHaveBeenCalledWith({ withdrawalId: 9 });
  });
});