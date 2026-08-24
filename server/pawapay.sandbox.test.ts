import { describe, expect, it } from "vitest";

const sandboxBaseUrl = "https://api.sandbox.pawapay.io";
const unknownDepositId = "00000000-0000-4000-8000-000000000000";

describe("pawaPay sandbox", () => {
  it("authentifie le jeton par une recherche de dépôt non existant, sans initier de paiement", async () => {
    const token = process.env.PAWAPAY_API_TOKEN;
    expect(token, "PAWAPAY_API_TOKEN doit être configuré").toBeTruthy();

    const response = await fetch(`${sandboxBaseUrl}/v2/deposits/${unknownDepositId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(response.status, `pawaPay sandbox a répondu ${response.status}`).toBe(200);
    const payload = await response.json() as { status?: string };
    expect(payload.status).toBe("NOT_FOUND");
  }, 15_000);
});
