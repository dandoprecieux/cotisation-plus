import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), refetch: vi.fn(), toastSuccess: vi.fn(), toastError: vi.fn(), settings: { showContributorList: true, showContributionMessages: true }, pending: false, fail: false }));

vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: { name: "Aminata Diallo", email: "aminata@example.com" } }) }));
vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/ui/button", () => ({ Button: ({ children, onClick, disabled }: any) => <button type="button" onClick={onClick} disabled={disabled}>{children}</button> }));
vi.mock("@/components/ui/switch", () => ({ Switch: ({ checked, onCheckedChange, disabled, ...props }: any) => <button type="button" role="switch" aria-checked={checked} onClick={() => onCheckedChange(!checked)} disabled={disabled} {...props} /> }));
vi.mock("@/lib/api", () => ({
  api: {
    getSettings: { useQuery: () => ({ data: mocks.settings, isLoading: false, refetch: mocks.refetch }) },
    updateSettings: { useMutation: (options: any) => ({ isPending: mocks.pending, mutate: (input: unknown) => { mocks.mutate(input); if (mocks.fail) options.onError(new Error("Échec de sauvegarde")); else options.onSuccess(); } }) },
  },
}));
vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: mocks.toastError } }));

import Settings from "./Settings";

afterEach(() => { cleanup(); mocks.mutate.mockClear(); mocks.refetch.mockClear(); mocks.toastSuccess.mockClear(); mocks.toastError.mockClear(); mocks.pending = false; mocks.fail = false; });

describe("paramètres organisateur", () => {
  it("modifie les réglages de visibilité et confirme la sauvegarde", async () => {
    const user = userEvent.setup();
    render(<Settings />);
    const switches = screen.getAllByRole("switch");
    await waitFor(() => expect(switches[0].getAttribute("aria-checked")).toBe("true"));
    await user.click(switches[1]);
    await user.click(switches[0]);
    await user.click(screen.getByRole("button", { name: /enregistrer/i }));
    expect(mocks.mutate).toHaveBeenCalledWith({ showContributorList: false, showContributionMessages: false });
    expect(mocks.refetch).toHaveBeenCalled();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Vos préférences de visibilité ont été enregistrées.");
  });

  it("désactive la sauvegarde pendant l'enregistrement", () => {
    mocks.pending = true;
    render(<Settings />);
    const button = screen.getByRole("button", { name: "Enregistrement…" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it("affiche un retour d'erreur en cas d'échec de sauvegarde", async () => {
    mocks.fail = true;
    const user = userEvent.setup();
    render(<Settings />);
    await user.click(screen.getByRole("button", { name: /enregistrer/i }));
    expect(mocks.toastError).toHaveBeenCalledWith("Échec de sauvegarde");
  });
});