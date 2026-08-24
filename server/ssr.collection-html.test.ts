import { afterEach, describe, expect, it, vi } from "vitest";
import { BRAND_OG_IMAGE } from "@shared/siteMeta";

afterEach(() => vi.unstubAllEnvs());

describe("HTML SSR d’une collecte partageable", () => {
  it("injecte les balises Open Graph absolues dans le document final", async () => {
    vi.resetModules();
    vi.stubEnv("CANONICAL_ORIGIN", "https://cotisation.example");
    vi.stubEnv("SITE_NAME", "Cotisation+");
    const { composeHtml } = await import("./_core/vite");
    const { render } = await import("../client/src/entry-server");
    const slug = "mariage-aissatou-mamadou";
    const result = await render(`/c/${slug}`, {
      publicCollection: async () => ({
        id: 31,
        organizerId: 1,
        slug,
        title: "Mariage de Aïssatou & Mamadou",
        description: "La famille se mobilise pour célébrer cette union.",
        eventType: "mariage",
        goalAmount: 1000000,
        deadline: null,
        photoUrl: null,
        status: "active",
        createdAt: new Date("2026-08-14"),
        updatedAt: new Date("2026-08-15"),
        totalCollected: 735000,
        contributorCount: 42,
        isOpen: true,
        latestContributions: [],
      }),
    });
    const html = composeHtml(
      "<html><head><!--app-head--></head><body><div id=\"root\"><!--app-html--></div></body></html>",
      result.html,
      result.head,
      result.dehydratedState,
    );

    expect(html).toContain("Mariage de Aïssatou &amp; Mamadou · Cotisation+");
    expect(html).toContain('property="og:description" content="La famille se mobilise pour célébrer cette union."');
    expect(html).toContain(`property="og:image" content="https://cotisation.example${BRAND_OG_IMAGE}"`);
    expect(html).toContain(`property="og:url" content="https://cotisation.example/c/${slug}"`);
    expect(html).toContain("La famille se mobilise pour célébrer cette union.");
  });

  it("rend les pages légales publiques avec un titre et du contenu utiles", async () => {
    const { render } = await import("../client/src/entry-server");
    const result = await render("/conditions-generales", { publicCollection: vi.fn() });
    expect(result.head.canonicalPath).toBe("/conditions-generales");
    expect(result.head.notFound).toBeUndefined();
    expect(result.html).toContain("Conditions générales d’utilisation");
    expect(result.html).toContain("Objet du service");
  });

  it("conserve un shell protégé et non indexé pour la route des paramètres", async () => {
    const { render } = await import("../client/src/entry-server");
    const result = await render("/parametres", { publicCollection: vi.fn() });
    expect(result.head).toMatchObject({ noindex: true });
    expect(result.html).toContain('data-slot="skeleton"');
  });
});
