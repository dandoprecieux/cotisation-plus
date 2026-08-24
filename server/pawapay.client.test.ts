import { afterEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.hoisted(() => vi.fn());

vi.mock("./_core/env", () => ({ ENV: { pawaPayApiToken: "sandbox-test-token", pawaPayBaseUrl: "https://api.sandbox.pawapay.io" } }));

import { initiatePawaPayDeposit } from "./pawapay";

describe("client pawaPay", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("initie un dépôt avec le payload V2 validé, sans champ country non accepté", async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ depositId: "00000000-0000-4000-8000-000000000333", status: "ACCEPTED" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(initiatePawaPayDeposit({ depositId: "00000000-0000-4000-8000-000000000333", amount: 1000, currency: "XOF", phoneNumber: "2250734567890", provider: "ORANGE_CIV", clientReferenceId: "COL-1" }))
      .resolves.toMatchObject({ status: "ACCEPTED" });
    const request = fetchMock.mock.calls[0];
    expect(request?.[0]).toBe("https://api.sandbox.pawapay.io/v2/deposits");
    const payload = JSON.parse(request?.[1]?.body as string);
    expect(payload).toMatchObject({ amount: "1000", currency: "XOF", payer: { accountDetails: { provider: "ORANGE_CIV" } } });
    expect(payload).not.toHaveProperty("country");
  });
});
