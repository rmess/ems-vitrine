import { describe, expect, it } from "vitest";
import { createRequestIds, readResponse, uuid } from "../../src/scripts/form";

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

describe("identifiant", () => {
  it("est unique et valide, sans dépendre de HTTPS", () => {
    const ids = Array.from({ length: 200 }, () => uuid());
    expect(new Set(ids).size).toBe(200);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
  });
});
