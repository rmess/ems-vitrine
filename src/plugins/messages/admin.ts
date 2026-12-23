import type { BlockResponse } from "@emdash-cms/blocks/server";
import { z } from "zod";
import type { Message } from "./domain";

export const MESSAGES_PAGE = "/messages";

export const interactionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("page_load"), page: z.string() }),
  z.object({
    type: z.literal("block_action"),
    action_id: z.string(),
    value: z.unknown().optional(),
  }),
]);

export interface Page<T> {
  items: { id: string; data: T }[];
  cursor?: string | undefined;
}

export function renderMessages(page: Page<Message>): BlockResponse {
  return {
    blocks: [
      { type: "header", text: "Messages" },
      {
        type: "table",
        page_action_id: "messages_page",
        empty_text: "Aucun message pour le moment.",
        ...(page.cursor ? { next_cursor: page.cursor } : {}),
        columns: [
          { key: "createdAt", label: "Reçu", format: "relative_time" },
          { key: "name", label: "Nom" },
          { key: "email", label: "E-mail" },
          { key: "offer", label: "Projet" },
          { key: "message", label: "Message" },
          { key: "delete", label: "Données", format: "element" },
        ],
        rows: page.items.map(({ id, data }) => ({
          createdAt: data.createdAt,
          name: data.name,
          email: data.email,
          offer: data.offer || "—",
          message: data.message,
          delete: {
            type: "button",
            action_id: "message_delete",
            label: "Supprimer",
            style: "danger",
            value: id,
            confirm: {
              title: `Supprimer le message de ${data.name} ?`,
              text: "Les coordonnées et le contenu seront effacés définitivement.",
              confirm: "Supprimer",
              deny: "Garder",
            },
          },
        })),
      },
    ],
  };
}
