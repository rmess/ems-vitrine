import { describe, expect, it } from "vitest";
import { createRequestIds, readResponse } from "../../src/scripts/form";

describe("createRequestIds", () => {
  it("garde l'identifiant pour un renvoi identique et le change sinon", () => {
    let count = 0;
    const requestId = createRequestIds(() => `id-${++count}`);
    expect(requestId({ total: 1 })).toBe("id-1");
    expect(requestId({ total: 1 })).toBe("id-1");
    expect(requestId({ total: 2 })).toBe("id-2");
  });
});

describe("readResponse", () => {
  it("extrait les données d'un succès", () => {
    expect(readResponse(true, { data: { reference: "EMS-1" } })).toEqual({
      ok: true,
      data: { reference: "EMS-1" },
    });
  });

  it("extrait le code et les détails d'une erreur", () => {
    const body = { error: { code: "INVALID_INPUT", details: { fields: { email: "Invalide" } } } };
    expect(readResponse(false, body)).toEqual({ ok: false, error: body.error });
  });

  it("reste exploitable si la réponse est inattendue", () => {
    expect(readResponse(false, "<html>")).toEqual({
      ok: false,
      error: { code: "UNKNOWN", details: {} },
    });
  });
});
