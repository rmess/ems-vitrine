import { validateBlockResponse } from "@emdash-cms/blocks/server";
import { describe, expect, it } from "vitest";
import { createPlugin } from "../../src/plugins/commandes";
import type { Order } from "../../src/plugins/commandes/domain";

const REQUEST_ID = "0d9f4c1e-7a52-4b0e-9d5c-3a1f5b8e2c47";

function createCollection() {
  const rows = new Map<string, Record<string, unknown>>();
  return {
    rows,
    get: (id: string) => Promise.resolve(rows.get(id) ?? null),
    delete: (id: string) => Promise.resolve(rows.delete(id)),
    compareAndSet: (id: string, _revision: null, data: Record<string, unknown>) => {
      if (rows.has(id)) return Promise.resolve({ applied: false });
      rows.set(id, data);
      return Promise.resolve({ applied: true, revision: "1" });
    },
    updateIf: (id: string, { set }: { set: Record<string, unknown> }) => {
      const row = rows.get(id);
      if (!row) return Promise.resolve({ applied: false });
      rows.set(id, { ...row, ...set });
      return Promise.resolve({ applied: true });
    },
    query: () =>
      Promise.resolve({ items: [...rows].map(([id, data]) => ({ id, data })), hasMore: false }),
    count: (where: Record<string, unknown> = {}) =>
      Promise.resolve(
        [...rows.values()].filter((row) =>
          Object.entries(where).every(([key, value]) => row[key] === value),
        ).length,
      ),
  };
}

function setup() {
  const plugin = createPlugin();
  const orders = createCollection();
  const messages = createCollection();
  const prices = new Map([
    ["pain", 55],
    ["cours", 35.5],
  ]);
  // Deux pages de résultats, pour vérifier que tout le catalogue est parcouru.
  const list = (_collection: string, options: { cursor?: string }) => {
    const all = [...prices].map(([slug, prix]) => ({
      slug,
      data: { title: `Offre ${slug}`, prix },
    }));
    return Promise.resolve(
      options.cursor ? { items: all.slice(1) } : { items: all.slice(0, 1), cursor: "suite" },
    );
  };

  const call = async (route: string, input: unknown): Promise<unknown> => {
    const handler = plugin.routes[route]?.handler;
    if (!handler) throw new Error(`Route absente : ${route}`);
    const context = { input, storage: { orders, messages }, content: { list } };
    return await handler(context as unknown as Parameters<typeof handler>[0]);
  };
  return { plugin, orders, messages, prices, call };
}

function order(overrides: Record<string, unknown> = {}) {
  return {
    requestId: REQUEST_ID,
    name: "Camille Durand",
    email: "camille@example.org",
    phone: "",
    note: "",
    website: "",
    items: [
      { slug: "pain", quantity: 2 },
      { slug: "cours", quantity: 1 },
    ],
    expectedTotalCents: 14550,
    ...overrides,
  };
}

describe("passer commande", () => {
  it("enregistre la commande avec les prix du CMS", async () => {
    const { call, orders } = setup();
    expect(await call("commander", order())).toEqual({
      reference: "EMS-0D9F4C1E",
      totalCents: 14550,
    });
    expect(orders.rows.get(REQUEST_ID)).toMatchObject({
      status: "nouvelle",
      email: "camille@example.org",
      lines: [
        { slug: "pain", title: "Offre pain", quantity: 2, unitCents: 5500 },
        { slug: "cours", title: "Offre cours", quantity: 1, unitCents: 3550 },
      ],
    });
  });

  it("refuse un total falsifié", async () => {
    const { call, orders } = setup();
    await expect(call("commander", order({ expectedTotalCents: 1 }))).rejects.toMatchObject({
      code: "PRICE_CHANGED",
      status: 409,
    });
    expect(orders.rows.size).toBe(0);
  });

  it("refuse une offre absente du catalogue publié", async () => {
    const { call } = setup();
    await expect(
      call("commander", order({ items: [{ slug: "brouillon", quantity: 1 }] })),
    ).rejects.toMatchObject({ code: "OFFER_UNAVAILABLE", details: { slugs: ["brouillon"] } });
  });

  it("ne crée pas de doublon quand la même demande est renvoyée, même après un changement de prix", async () => {
    const { call, orders, prices } = setup();
    const first = await call("commander", order());
    expect(await call("commander", order())).toEqual(first);
    prices.set("pain", 60);
    expect(await call("commander", order())).toEqual(first);
    expect(orders.rows.size).toBe(1);
  });

  it.each([
    ["name", { name: " " }],
    ["email", { email: "camille" }],
    ["phone", { phone: "abc" }],
    ["items", { items: [] }],
    ["items", { items: [{ slug: "pain", quantity: 21 }] }],
    ["items", { items: [{ slug: "pain", quantity: 1.5 }] }],
    [
      "items",
      {
        items: [
          { slug: "pain", quantity: 1 },
          { slug: "pain", quantity: 1 },
        ],
      },
    ],
    ["website", { website: "https://robot.example" }],
  ])("signale l'erreur sur le champ %s", async (field, overrides) => {
    const { call, orders } = setup();
    await expect(call("commander", order(overrides))).rejects.toMatchObject({
      code: "INVALID_INPUT",
      status: 422,
      details: { fields: { [field]: expect.any(String) as string } },
    });
    expect(orders.rows.size).toBe(0);
  });
});

describe("contact", () => {
  it("enregistre le message une seule fois", async () => {
    const { call, messages } = setup();
    const input = {
      requestId: REQUEST_ID,
      name: "Camille",
      email: "camille@example.org",
      message: "Bonjour, une question.",
    };
    await call("contact", input);
    await call("contact", input);
    expect(messages.rows.size).toBe(1);
  });
});

describe("administration", () => {
  const policy = { pluginPagePaths: ["/commandes", "/messages"], allowedImageHosts: [] };

  it("n'expose publiquement que les deux formulaires", () => {
    const { routes } = setup().plugin;
    const open = Object.keys(routes).filter((route) => routes[route]?.public);
    expect(open).toEqual(["commander", "contact"]);
  });

  it.each(["/commandes", "/messages"])("produit un écran valide pour %s", async (page) => {
    const { call } = setup();
    await call("commander", order());
    await call("contact", { ...order(), message: "Bonjour, une question." });
    const screen = await call("admin", { type: "page_load", page });
    expect(validateBlockResponse(screen, policy)).toEqual({ valid: true, errors: [] });
  });

  it("change le statut puis supprime la commande", async () => {
    const { call, orders } = setup();
    await call("commander", order());
    await call("admin", {
      type: "block_action",
      action_id: "order_status",
      value: `confirmée:${REQUEST_ID}`,
    });
    expect((orders.rows.get(REQUEST_ID) as unknown as Order).status).toBe("confirmée");

    await call("admin", { type: "block_action", action_id: "order_delete", value: REQUEST_ID });
    expect(orders.rows.size).toBe(0);
  });

  it("refuse un statut inconnu", async () => {
    const { call } = setup();
    await expect(
      call("admin", {
        type: "block_action",
        action_id: "order_status",
        value: `piratée:${REQUEST_ID}`,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});
