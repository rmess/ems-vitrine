import type { Block, BlockResponse } from "@emdash-cms/blocks/server";
import { z } from "zod";
import { formatCents } from "../../lib/money";
import { ORDER_STATUSES, type Message, type Order } from "./domain";

export const ORDERS_PAGE = "/commandes";
export const MESSAGES_PAGE = "/messages";

export const interactionInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("page_load"), page: z.string() }),
  z.object({
    type: z.literal("block_action"),
    action_id: z.string(),
    value: z.unknown().optional(),
  }),
]);

/** Valeur d'un choix de menu : « statut:identifiant ». */
export const statusChange = z
  .string()
  .transform((value) => {
    const separator = value.indexOf(":");
    return { status: value.slice(0, separator), id: value.slice(separator + 1) };
  })
  .pipe(z.object({ status: z.enum(ORDER_STATUSES), id: z.uuid() }));

export interface Page<T> {
  items: { id: string; data: T }[];
  cursor?: string | undefined;
}

export interface OrderStats {
  total: number;
  pending: number;
}

function deleteButton(actionId: string, id: string, subject: string) {
  return {
    type: "button",
    action_id: actionId,
    label: "Supprimer",
    style: "danger",
    value: id,
    confirm: {
      title: `Supprimer ${subject} ?`,
      text: "Les coordonnées et le contenu seront effacés définitivement.",
      confirm: "Supprimer",
      deny: "Garder",
    },
  } as const;
}

export function renderOrders(page: Page<Order>, stats: OrderStats): BlockResponse {
  const blocks: Block[] = [
    { type: "header", text: "Commandes" },
    {
      type: "stats",
      items: [
        { label: "À traiter", value: stats.pending },
        { label: "Total", value: stats.total },
      ],
    },
    {
      type: "table",
      page_action_id: "orders_page",
      empty_text: "Aucune commande pour le moment.",
      ...(page.cursor ? { next_cursor: page.cursor } : {}),
      columns: [
        { key: "reference", label: "Référence", format: "code" },
        { key: "createdAt", label: "Reçue", format: "relative_time" },
        { key: "customer", label: "Client" },
        { key: "lines", label: "Offres" },
        { key: "note", label: "Message" },
        { key: "total", label: "Total" },
        { key: "status", label: "Statut", format: "badge" },
        { key: "change", label: "Suivi", format: "element" },
        { key: "delete", label: "Données", format: "element" },
      ],
      rows: page.items.map(({ id, data }) => ({
        reference: data.reference,
        createdAt: data.createdAt,
        customer: [data.name, data.email, data.phone].filter(Boolean).join(" · "),
        lines: data.lines.map((line) => `${line.quantity} × ${line.title}`).join(", "),
        note: data.note || "—",
        total: formatCents(data.totalCents),
        status: data.status,
        change: {
          type: "menu",
          action_id: "order_status",
          label: "Changer le statut",
          items: ORDER_STATUSES.filter((status) => status !== data.status).map((status) => ({
            label: status,
            value: `${status}:${id}`,
          })),
        },
        delete: deleteButton("order_delete", id, `la commande ${data.reference}`),
      })),
    },
  ];
  return { blocks };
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
          { key: "message", label: "Message" },
          { key: "delete", label: "Données", format: "element" },
        ],
        rows: page.items.map(({ id, data }) => ({
          createdAt: data.createdAt,
          name: data.name,
          email: data.email,
          message: data.message,
          delete: deleteButton("message_delete", id, `le message de ${data.name}`),
        })),
      },
    ],
  };
}
