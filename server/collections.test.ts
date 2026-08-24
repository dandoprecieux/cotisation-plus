import { describe, expect, it, vi } from "vitest";
import { collectionIsOpen, formatFcfa, slugifyCollectionTitle } from "@shared/collection";
import { contributionsToCsv } from "@shared/exportCsv";

describe("outils de collecte", () => {
  it("génère un slug lisible à partir d’un titre français", () => {
    expect(slugifyCollectionTitle("Obsèques de Maman — Famille Diop")).toBe("obseques-de-maman-famille-diop");
  });

  it("détecte une collecte fermée ou expirée", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-08-14T10:00:00Z"));
    expect(collectionIsOpen(new Date("2026-08-13T00:00:00Z"), "active")).toBe(false);
    expect(collectionIsOpen(null, "closed")).toBe(false);
    expect(collectionIsOpen(new Date("2026-08-15T00:00:00Z"), "active")).toBe(true);
    vi.useRealTimers();
  });

  it("formate les montants en FCFA", () => {
    expect(formatFcfa(125000)).toBe("125 000 FCFA");
  });

  it("produit un export CSV exploitable par un trésorier", () => {
    const csv = contributionsToCsv([
      { contributorName: "Awa Ndiaye", amount: 10000, message: "Courage, famille.", createdAt: new Date("2026-08-14") },
    ]);
    expect(csv).toContain("Contributeur,Montant (FCFA),Message,Date");
    expect(csv).toContain('Awa Ndiaye,10000,"Courage, famille.",14/08/2026');
  });
});
