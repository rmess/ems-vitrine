import {
  definePlugin,
  definePluginRoute,
  PluginRouteError,
  type PluginContext,
  type StorageCollection,
} from "emdash";
import type { z } from "zod";
import {
  interactionInput,
  MESSAGES_PAGE,
  ORDERS_PAGE,
  renderMessages,
  renderOrders,
  statusChange,
} from "./admin";
import {
  buildOrder,
  messageInput,
  orderInput,
  type Message,
  type Order,
  type PublishedOffer,
} from "./domain";

export const PLUGIN_ID = "commandes";
const PAGE_SIZE = 25;
const JSON_BODY = { body: "json", maxBytes: 64 * 1024 } as const;

// Le stockage EmDash est typé `unknown` ; ce plugin est seul à y écrire.
function ordersOf(ctx: PluginContext): StorageCollection<Order> {
  return ctx.storage["orders"] as StorageCollection<Order>;
}
function messagesOf(ctx: PluginContext): StorageCollection<Message> {
  return ctx.storage["messages"] as StorageCollection<Message>;
}

/** Valide la saisie et renvoie les erreurs par champ, prêtes à afficher dans le formulaire. */
function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? "form");
    fields[field] ??= issue.message;
  }
  throw new PluginRouteError("INVALID_INPUT", "Certaines informations sont à corriger.", 422, {
    fields,
  });
}

async function listPublishedOffers(ctx: PluginContext): Promise<PublishedOffer[]> {
  if (!ctx.content) throw new Error("Le plugin doit avoir la permission content:read.");
  const offers: PublishedOffer[] = [];
  let cursor: string | undefined;
  do {
    const page = await ctx.content.list("offres", {
      limit: 100,
      where: { status: "published" },
      ...(cursor ? { cursor } : {}),
    });
    for (const { slug, data } of page.items) {
      const title = data["title"];
      const price = data["prix"];
      if (slug && typeof title === "string" && typeof price === "number") {
        offers.push({ slug, title, priceEuros: price });
      }
    }
    cursor = page.cursor;
  } while (cursor);
  return offers;
}

async function placeOrder(input: unknown, ctx: PluginContext) {
  const request = validate(orderInput, input);
  const orders = ordersOf(ctx);

  const result = buildOrder(request, await listPublishedOffers(ctx), new Date());
  if (!result.ok) {
    // La même demande a pu être enregistrée avant un changement de prix.
    const existing = await orders.get(request.requestId);
    if (existing) return { reference: existing.reference, totalCents: existing.totalCents };
    if (result.reason === "unavailable") {
      throw new PluginRouteError("OFFER_UNAVAILABLE", "Une offre n'est plus disponible.", 409, {
        slugs: result.slugs,
      });
    }
    throw new PluginRouteError("PRICE_CHANGED", "Un prix a changé entre-temps.", 409, {
      totalCents: result.totalCents,
    });
  }

  const created = await orders.compareAndSet(request.requestId, null, result.order);
  const saved = created.applied ? result.order : await orders.get(request.requestId);
  if (!saved) throw new PluginRouteError("ORDER_CONFLICT", "Merci de renvoyer la demande.", 409);
  return { reference: saved.reference, totalCents: saved.totalCents };
}

async function sendMessage(input: unknown, ctx: PluginContext) {
  const { requestId, name, email, message } = validate(messageInput, input);
  await messagesOf(ctx).compareAndSet(requestId, null, {
    name,
    email,
    message,
    createdAt: new Date().toISOString(),
  });
  return { received: true };
}

async function ordersPage(ctx: PluginContext, cursor?: string) {
  const orders = ordersOf(ctx);
  const [page, total, pending] = await Promise.all([
    orders.query({
      orderBy: { createdAt: "desc" },
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    }),
    orders.count(),
    orders.count({ status: "nouvelle" }),
  ]);
  return renderOrders(page, { total, pending });
}

async function messagesPage(ctx: PluginContext, cursor?: string) {
  return renderMessages(
    await messagesOf(ctx).query({
      orderBy: { createdAt: "desc" },
      limit: PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    }),
  );
}

function readCursor(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null || !("cursor" in value)) return undefined;
  return typeof value.cursor === "string" ? value.cursor : undefined;
}

async function handleAdmin(input: unknown, ctx: PluginContext) {
  const interaction = validate(interactionInput, input);
  if (interaction.type === "page_load") {
    return interaction.page === MESSAGES_PAGE ? messagesPage(ctx) : ordersPage(ctx);
  }

  const { action_id: action, value } = interaction;
  switch (action) {
    case "orders_page":
      return ordersPage(ctx, readCursor(value));
    case "messages_page":
      return messagesPage(ctx, readCursor(value));
    case "order_status": {
      const { id, status } = validate(statusChange, value);
      const { applied } = await ordersOf(ctx).updateIf(id, { where: {}, set: { status } });
      return {
        ...(await ordersPage(ctx)),
        toast: applied
          ? { message: `Commande ${status}.`, type: "success" }
          : { message: "Cette commande n'existe plus.", type: "error" },
      };
    }
    case "order_delete":
      await ordersOf(ctx).delete(String(value));
      return {
        ...(await ordersPage(ctx)),
        toast: { message: "Commande supprimée.", type: "success" },
      };
    case "message_delete":
      await messagesOf(ctx).delete(String(value));
      return {
        ...(await messagesPage(ctx)),
        toast: { message: "Message supprimé.", type: "success" },
      };
    default:
      throw PluginRouteError.badRequest(`Action inconnue : ${action}`);
  }
}

export function createPlugin() {
  return definePlugin({
    id: PLUGIN_ID,
    version: "0.1.0",
    capabilities: ["content:read"],
    storage: {
      orders: { indexes: ["createdAt", "status"] },
      messages: { indexes: ["createdAt"] },
    },
    routes: {
      commander: definePluginRoute({
        public: true,
        methods: ["POST"],
        request: JSON_BODY,
        handler: (ctx) => placeOrder(ctx.input, ctx),
      }),
      contact: definePluginRoute({
        public: true,
        methods: ["POST"],
        request: JSON_BODY,
        handler: (ctx) => sendMessage(ctx.input, ctx),
      }),
      admin: {
        permission: "plugins:manage",
        handler: (ctx) => handleAdmin(ctx.input, ctx),
      },
    },
    admin: {
      pages: [
        { path: ORDERS_PAGE, label: "Commandes", icon: "list" },
        { path: MESSAGES_PAGE, label: "Messages", icon: "envelope" },
      ],
    },
  });
}
