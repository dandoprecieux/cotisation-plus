import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { BRAND_OG_IMAGE, SITE_NAME } from "@shared/siteMeta";
import { prefetchForPath } from "./prefetch";

describe("préchargement SSR d’une collecte", () => {
  it("prépare une carte Open Graph propre pour un lien de collecte public", async () => {
    const publicCollection = vi.fn().mockResolvedValue({
      id: 15,
      organizerId: 2,
      slug: "mariage-aissatou-mamadou",
      title: "Mariage de Aïssatou & Mamadou",
      description: "La famille se mobilise pour célébrer l’union de nos deux enfants.",
      eventType: "mariage",
      goalAmount: 1000000,
      deadline: new Date("2026-12-20"),
      photoUrl: null,
      status: "active",
      createdAt: new Date("2026-08-14"),
      updatedAt: new Date("2026-08-15"),
      totalCollected: 735000,
      contributorCount: 42,
      isOpen: true,
      latestContributions: [],
    });
    const queryClient = new QueryClient();

    const head = await prefetchForPath("/c/mariage-aissatou-mamadou", queryClient, { publicCollection });

    expect(publicCollection).toHaveBeenCalledWith("mariage-aissatou-mamadou");
    expect(head).toMatchObject({
      title: `Mariage de Aïssatou & Mamadou · ${SITE_NAME}`,
      description: "La famille se mobilise pour célébrer l’union de nos deux enfants.",
      ogType: "article",
      ogImage: BRAND_OG_IMAGE,
      canonicalPath: "/c/mariage-aissatou-mamadou",
      locale: "fr_FR",
    });
  });

  it("prépare des métadonnées valides pour les pages légales publiques", async () => {
    const head = await prefetchForPath("/conditions-generales", new QueryClient(), { publicCollection: vi.fn() });
    expect(head).toMatchObject({
      title: `Conditions générales d’utilisation · ${SITE_NAME}`,
      canonicalPath: "/conditions-generales",
      locale: "fr_FR",
    });
    expect(head.notFound).toBeUndefined();
  });
});
