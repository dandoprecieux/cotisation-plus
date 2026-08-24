import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ mutate: vi.fn(), toastSuccess: vi.fn() }));

vi.mock("@/components/DashboardLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/ui/button", () => ({ Button: ({ children, onClick, disabled }: any) => <button type="button" onClick={onClick} disabled={disabled}>{children}</button> }));
vi.mock("@/components/ui/textarea", () => ({ Textarea: (props: any) => <textarea {...props} /> }));
vi.mock("@/lib/trpc", () => ({ trpc: { testimonials: { create: { useMutation: (options: any) => ({ isPending: false, mutate: (input: unknown) => { mocks.mutate(input); options.onSuccess(); } }) } } } }));
vi.mock("sonner", () => ({ toast: { success: mocks.toastSuccess, error: vi.fn() } }));

import ShareExperience from "./ShareExperience";

afterEach(() => { cleanup(); mocks.mutate.mockClear(); mocks.toastSuccess.mockClear(); });

describe("formulaire d’avis", () => {
  it("valide le retour puis affiche la confirmation après soumission", async () => {
    const user = userEvent.setup();
    render(<ShareExperience />);
    const submit = screen.getByRole("button", { name: "Envoyer mon retour" }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await user.click(screen.getByRole("radio", { name: "5 étoiles" }));
    await user.type(screen.getByRole("textbox"), "Cette plateforme a vraiment simplifié le suivi de notre collecte familiale.");
    expect((screen.getByRole("button", { name: "Envoyer mon retour" }) as HTMLButtonElement).disabled).toBe(false);
    await user.click(screen.getByRole("button", { name: "Envoyer mon retour" }));
    expect(mocks.mutate).toHaveBeenCalledWith(expect.objectContaining({ rating: 5 }));
    expect(await screen.findByText("Merci pour votre retour.")).toBeTruthy();
  });
});
