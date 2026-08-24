import { describe, expect, it } from "vitest";

describe("clé ExchangeRate-API", () => {
  it("retourne un jeu de taux pour la devise de référence XOF", async () => {
    const apiKey = process.env.EXCHANGERATE_API_KEY;
    expect(apiKey).toBeTruthy();
    const response = await fetch(`https://v6.exchangerate-api.com/v6/${apiKey}/latest/XOF`);
    const payload = await response.json() as { result?: string; conversion_rates?: Record<string, number> };
    expect(response.ok).toBe(true);
    expect(payload.result).toBe("success");
    expect(payload.conversion_rates?.XOF).toBe(1);
  }, 20_000);
});
