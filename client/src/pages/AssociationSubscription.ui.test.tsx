import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  initiate: vi.fn(),
  onInitiateSuccess: null as null | ((result: any) => void),
  invalidate: vi.fn(),
  setLocation: vi.fn(),
  activeSubscription: null as any,
}));

vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ isAuthenticated: true, loading: false }) }));
vi.mock("@/components/Logo", () => ({ Logo: () => <span>Cotisation+</span> }));
vi.mock("@/components/ui/button", () => ({ Button: ({ children, onClick, type = "button", disabled }: any) => <button type={type} onClick={onClick} disabled={disabled}>{children}</button> }));
vi.mock("@/const", () => ({ startLogin: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() } }));
vi.mock("wouter", () => ({ useLocation: () => ["/association", mocks.setLocation] }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  subscriptions: {
    mine: { useQuery: () => ({ data: mocks.activeSubscription, isLoading: false }) },
    initiateAssociationPawaPay: { useMutation: (options: any) => { mocks.onInitiateSuccess = options.onSuccess; return { isPending: false, mutate: mocks.initiate }; } },
    associationPaymentStatus: { useQuery: () => ({ isFetching: false, refetch: vi.fn() }) },
  },
  payments: { options: { useQuery: () => ({ data: [
    { country: "CIV", countryName: "Côte d’Ivoire", dialCode: "225", provider: "MTN_MOMO_CIV", providerName: "MTN Mobile Money", currency: "XOF", minAmount: 100, maxAmount: 2_000_000, decimalsInAmount: "NONE", status: "OPERATIONAL" },
    { country: "CIV", countryName: "Côte d’Ivoire", dialCode: "225", provider: "ORANGE_CIV", providerName: "Orange Money", currency: "XOF", minAmount: 100, maxAmount: 2_000_000, decimalsInAmount: "NONE", status: "OPERATIONAL" },
  ] }) } },
  useUtils: () => ({ subscriptions: { mine: { invalidate: mocks.invalidate } } }),
} }));

import AssociationSubscription from "./AssociationSubscription";

afterEach(() => { cleanup(); mocks.initiate.mockReset(); mocks.invalidate.mockReset(); mocks.onInitiateSuccess = null; mocks.activeSubscription = null; });

describe("abonnement Association pawaPay", () => {
  it("envoie le numéro et l’opérateur choisis puis affiche l’attente de confirmation", async () => {
    mocks.initiate.mockImplementation((input) => mocks.onInitiateSuccess?.({ depositId: "00000000-0000-4000-8000-000000000999", status: "pending", providerStatus: "ACCEPTED", failureMessage: null, endsAt: null }) && input);
    const user = userEvent.setup();
    render(<AssociationSubscription />);
    await user.type(screen.getByLabelText("Votre numéro Mobile Money"), "2250734567890");
    await user.selectOptions(screen.getByLabelText("Votre opérateur"), "ORANGE_CIV");
    await user.click(screen.getByRole("button", { name: /Activer Association/ }));
    expect(mocks.initiate).toHaveBeenCalledWith({ phoneNumber: "2250734567890", country: "CIV", currency: "XOF", provider: "ORANGE_CIV" });
    expect(screen.getByText("Confirmez sur votre téléphone")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Vérifier le paiement" })).toBeTruthy();
  });

  it("affiche l’offre active dès que pawaPay confirme le règlement", async () => {
    mocks.initiate.mockImplementation(() => mocks.onInitiateSuccess?.({ depositId: "00000000-0000-4000-8000-000000000100", status: "active", providerStatus: "COMPLETED", failureMessage: null, endsAt: "2026-09-14T00:00:00.000Z" }));
    const user = userEvent.setup();
    render(<AssociationSubscription />);
    await user.type(screen.getByLabelText("Votre numéro Mobile Money"), "2250734567890");
    await user.click(screen.getByRole("button", { name: /Activer Association/ }));
    expect(screen.getByText("Offre Association active")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Prolonger d’un mois" })).toBeTruthy();
  });

  it("affiche le motif d’un refus pawaPay et permet de recommencer", async () => {
    mocks.initiate.mockImplementation(() => mocks.onInitiateSuccess?.({ depositId: "00000000-0000-4000-8000-000000000101", status: "failed", providerStatus: "FAILED", failureMessage: "Le client a annulé l’autorisation de paiement.", endsAt: null }));
    const user = userEvent.setup();
    render(<AssociationSubscription />);
    await user.type(screen.getByLabelText("Votre numéro Mobile Money"), "2250734567030");
    await user.click(screen.getByRole("button", { name: /Activer Association/ }));
    expect(screen.getByRole("alert").textContent).toContain("Le client a annulé l’autorisation de paiement.");
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
  });

  it("ouvre une nouvelle demande Mobile Money lorsque l’organisateur prolonge une offre active", async () => {
    mocks.activeSubscription = { isActive: true, endsAt: "2026-09-02T00:00:00.000Z" };
    const user = userEvent.setup();
    render(<AssociationSubscription />);
    await user.click(screen.getByRole("button", { name: "Prolonger d’un mois" }));
    expect(screen.getByRole("button", { name: /Activer Association/ })).toBeTruthy();
    await user.type(screen.getByLabelText("Votre numéro Mobile Money"), "2250734567890");
    await user.click(screen.getByRole("button", { name: /Activer Association/ }));
    expect(mocks.initiate).toHaveBeenCalledWith({ phoneNumber: "2250734567890", country: "CIV", currency: "XOF", provider: "MTN_MOMO_CIV" });
  });
});
