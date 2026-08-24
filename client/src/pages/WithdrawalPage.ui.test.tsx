import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const defaultOverview = { collectionId: 11, currency: "XOF", availableBalance: 97_000, payoutFeeAmount: 0, safetyHoldAmount: 0, safetyHoldCount: 0, nextAvailableAt: null, destinations: [], withdrawals: [] };
const mocks = vi.hoisted(() => ({ register: vi.fn(), request: vi.fn(), invalidate: vi.fn(), overview: null as any }));
mocks.overview = defaultOverview;

vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/components/ui/button", () => ({ Button: ({ children, ...props }: any) => <button {...props}>{children}</button> }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  withdrawals: {
    overview: { useQuery: () => ({ isLoading: false, data: mocks.overview }) },
    registerDestination: { useMutation: () => ({ mutate: mocks.register, isPending: false }) },
    request: { useMutation: () => ({ mutate: mocks.request, isPending: false }) },
  },
  payments: { options: { useQuery: () => ({ data: [{ country: "CIV", countryName: "Côte d’Ivoire", dialCode: "225", provider: "ORANGE_CIV", providerName: "Orange Money", currency: "XOF", minAmount: 100, maxAmount: 2_000_000, decimalsInAmount: "NONE", status: "OPERATIONAL" }] }) } },
  useUtils: () => ({ withdrawals: { overview: { invalidate: mocks.invalidate } } }),
} }));
vi.mock("wouter", () => ({ useRoute: () => [true, { slug: "mariage-test" }], useLocation: () => ["/retraits/mariage-test", vi.fn()] }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import WithdrawalPage from "./WithdrawalPage";

afterEach(() => { cleanup(); vi.clearAllMocks(); mocks.overview = defaultOverview; });

describe("retrait Mobile Money", () => {
  it("affiche le solde disponible et bloque la demande sans destination vérifiée", () => {
    render(<WithdrawalPage />);
    expect(screen.getAllByText("97 000 FCFA").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Récupérer les fonds de la collecte" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Demander le retrait" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/Cotisation\+ le contrôlera immédiatement auprès de pawaPay/)).toBeTruthy();
  });

  it("détaille le montant reçu, les frais et le solde immobilisé avant la demande", () => {
    render(<WithdrawalPage />);
    fireEvent.change(screen.getByRole("spinbutton", { name: "Montant de retrait" }), { target: { value: "20000" } });

    expect(screen.getByText("Montant reçu sur le portefeuille")).toBeTruthy();
    expect(screen.getByText("Frais de retrait Cotisation+")).toBeTruthy();
    expect(screen.getByText("Solde immobilisé")).toBeTruthy();
    expect(screen.getAllByText("20 000 FCFA").length).toBeGreaterThan(0);
    expect(screen.getByText("0 FCFA")).toBeTruthy();
  });

  it("présélectionne l’unique portefeuille Mobile Money vérifié", async () => {
    mocks.overview = { ...defaultOverview, destinations: [{ id: 4, provider: "MTN_MOMO_CIV", phoneNumber: "2250503456789", currency: "XOF", status: "verified" }] };
    render(<WithdrawalPage />);

    await waitFor(() => expect((screen.getByRole("combobox", { name: "Destination validée par pawaPay" }) as HTMLSelectElement).value).toBe("4"));
  });
});
