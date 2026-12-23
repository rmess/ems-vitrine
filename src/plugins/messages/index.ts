import {
  definePlugin,
  definePluginRoute,
  PluginRouteError,
  type PluginContext,
  type StorageCollection,
} from "emdash";
import type { z } from "zod";
import { interactionInput, MESSAGES_PAGE, renderMessages } from "./admin";
import { messageInput, type Message } from "./domain";

export const PLUGIN_ID = "messages";
const PAGE_SIZE = 25;

// Le stockage EmDash est typé `unknown` ; ce plugin est seul à y écrire.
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

async function sendMessage(input: unknown, ctx: PluginContext) {
  const { requestId, name, email, offer, message } = validate(messageInput, input);
  await messagesOf(ctx).compareAndSet(requestId, null, {
    name,
    email,
    offer,
    message,
    createdAt: new Date().toISOString(),
  });
  return { received: true };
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
  if (interaction.type === "page_load") return messagesPage(ctx);

  const { action_id: action, value } = interaction;
  switch (action) {
    case "messages_page":
      return messagesPage(ctx, readCursor(value));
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
    capabilities: [],
    storage: { messages: { indexes: ["createdAt"] } },
    routes: {
      contact: definePluginRoute({
        public: true,
        methods: ["POST"],
        request: { body: "json", maxBytes: 64 * 1024 },
        handler: (ctx) => sendMessage(ctx.input, ctx),
      }),
      admin: {
        permission: "plugins:manage",
        handler: (ctx) => handleAdmin(ctx.input, ctx),
      },
    },
    admin: { pages: [{ path: MESSAGES_PAGE, label: "Messages", icon: "envelope" }] },
  });
}
