import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ setLocation: vi.fn(), startLogin: vi.fn() }));

vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ isAuthenticated: true }) }));
vi.mock("@/const", () => ({ startLogin: mocks.startLogin }));
vi.mock("@/lib/trpc", () => ({ trpc: { testimonials: { published: { useQuery: () => ({ data: [], isLoading: false }) } } } }));
vi.mock("@/components/Logo", () => ({ Logo: () => <span>Cotisation+</span> }));
vi.mock("@/components/MoneyProgress", () => ({ MoneyProgress: () => <span>Progression</span> }));
vi.mock("@/components/Reveal", () => ({ Reveal: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("wouter", () => ({ useLocation: () => ["/", mocks.setLocation] }));

import Home from "./Home";

afterEach(() => { cleanup(); mocks.setLocation.mockClear(); });

describe("footer de la landing page", () => {
  it("oriente vers les pages légales publiées", async () => {
    const user = userEvent.setup();
    render(<Home />);
    await user.click(screen.getByRole("button", { name: "CGU" }));
    await user.click(screen.getByRole("button", { name: "Confidentialité" }));
    await user.click(screen.getByRole("button", { name: "Mentions légales" }));
    expect(mocks.setLocation).toHaveBeenNthCalledWith(1, "/conditions-generales");
    expect(mocks.setLocation).toHaveBeenNthCalledWith(2, "/confidentialite");
    expect(mocks.setLocation).toHaveBeenNthCalledWith(3, "/mentions-legales");
  });

  it("ouvre le parcours Association pour un organisateur connecté", async () => {
    const user = userEvent.setup();
    render(<Home />);
    await user.click(screen.getByRole("button", { name: /Passer à Association/ }));
    expect(mocks.setLocation).toHaveBeenCalledWith("/association");
  });
});
