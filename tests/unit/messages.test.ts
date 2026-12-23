import { validateBlockResponse } from "@emdash-cms/blocks/server";
import { describe, expect, it } from "vitest";
import { createPlugin } from "../../src/plugins/messages";

const REQUEST_ID = "0d9f4c1e-7a52-4b0e-9d5c-3a1f5b8e2c47";

function setup() {
  const plugin = createPlugin();
  const rows = new Map<string, Record<string, unknown>>();
  const messages = {
    delete: (id: string) => Promise.resolve(rows.delete(id)),
    compareAndSet: (id: string, _revision: null, data: Record<string, unknown>) => {
      if (rows.has(id)) return Promise.resolve({ applied: false });
      rows.set(id, data);
      return Promise.resolve({ applied: true, revision: "1" });
    },
    query: () =>
      Promise.resolve({ items: [...rows].map(([id, data]) => ({ id, data })), hasMore: false }),
  };
  const call = async (route: string, input: unknown): Promise<unknown> => {
    const handler = plugin.routes[route]?.handler;
    if (!handler) throw new Error(`Route absente : ${route}`);
    const context = { input, storage: { messages } };
    return await handler(context as unknown as Parameters<typeof handler>[0]);
  };
  return { plugin, rows, call };
}

function message(overrides: Record<string, unknown> = {}) {
  return {
    requestId: REQUEST_ID,
    name: "Camille Durand",
    email: "camille@example.org",
    offer: "App mobile",
    message: "Bonjour, une question.",
    website: "",
    ...overrides,
  };
}

describe("contact", () => {
  it("enregistre le message et l'offre choisie, une seule fois", async () => {
    const { call, rows } = setup();
    await call("contact", message());
    await call("contact", message());
    expect(rows.size).toBe(1);
    expect(rows.get(REQUEST_ID)).toMatchObject({
      name: "Camille Durand",
      offer: "App mobile",
      message: "Bonjour, une question.",
    });
  });

  it("accepte un message sans offre", async () => {
    const { call, rows } = setup();
    await call("contact", message({ offer: undefined }));
    expect(rows.get(REQUEST_ID)).toMatchObject({ offer: "" });
  });

  it.each([
    ["name", { name: " " }],
    ["email", { email: "camille" }],
    ["message", { message: "court" }],
    ["offer", { offer: "x".repeat(201) }],
    ["website", { website: "https://robot.example" }],
  ])("signale l'erreur sur le champ %s", async (field, overrides) => {
    const { call, rows } = setup();
    await expect(call("contact", message(overrides))).rejects.toMatchObject({
      code: "INVALID_INPUT",
      status: 422,
      details: { fields: { [field]: expect.any(String) as string } },
    });
    expect(rows.size).toBe(0);
  });
});

describe("administration", () => {
  it("n'expose publiquement que le formulaire de contact", () => {
    const { routes } = setup().plugin;
    expect(Object.keys(routes).filter((route) => routes[route]?.public)).toEqual(["contact"]);
  });

  it("produit un écran valide", async () => {
    const { call } = setup();
    await call("contact", message());
    const screen = await call("admin", { type: "page_load", page: "/messages" });
    const policy = { pluginPagePaths: ["/messages"], allowedImageHosts: [] };
    expect(validateBlockResponse(screen, policy)).toEqual({ valid: true, errors: [] });
  });

  it("supprime un message", async () => {
    const { call, rows } = setup();
    await call("contact", message());
    await call("admin", { type: "block_action", action_id: "message_delete", value: REQUEST_ID });
    expect(rows.size).toBe(0);
  });

  it("refuse une action inconnue", async () => {
    const { call } = setup();
    await expect(
      call("admin", { type: "block_action", action_id: "inconnue" }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
