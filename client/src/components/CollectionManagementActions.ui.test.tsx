import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  setStatus: vi.fn(),
  remove: vi.fn(),
  invalidateMine: vi.fn(),
  invalidateDetail: vi.fn(),
}));

vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ collections: { mine: { invalidate: mocks.invalidateMine }, detail: { invalidate: mocks.invalidateDetail } } }),
  collections: {
    update: { useMutation: () => ({ isPending: false, mutate: mocks.update }) },
    setStatus: { useMutation: () => ({ isPending: false, mutate: mocks.setStatus }) },
    delete: { useMutation: () => ({ isPending: false, mutate: mocks.remove }) },
  },
} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { CollectionManagementActions } from "./CollectionManagementActions";

const collection = { slug: "mariage-fall", title: "Mariage Fall", description: "Une collecte transparente pour accompagner notre famille.", goalAmount: 100000, deadline: null, status: "active" as const };

afterEach(() => { cleanup(); Object.values(mocks).forEach((mock) => mock.mockReset()); });

describe("actions de gestion de collecte", () => {
  it("demande confirmation avant de clôturer une collecte", async () => {
    const user = userEvent.setup();
    render(<CollectionManagementActions collection={collection} onExport={vi.fn()} onWithdraw={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Clôturer" }));
    expect(screen.getByRole("heading", { name: "Clôturer cette collecte ?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clôturer la collecte" }));
    expect(mocks.setStatus).toHaveBeenCalledWith({ slug: "mariage-fall", status: "closed" });
  });

  it("demande confirmation avant la suppression définitive", async () => {
    const user = userEvent.setup();
    render(<CollectionManagementActions collection={collection} onExport={vi.fn()} onWithdraw={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Supprimer" }));
    expect(screen.getByRole("heading", { name: "Supprimer définitivement cette collecte ?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Supprimer définitivement" }));
    expect(mocks.remove).toHaveBeenCalledWith({ slug: "mariage-fall" });
  });
});
