interface ApiError {
  code: string;
  details: Record<string, unknown>;
}

export type ApiResult = { ok: true; data: unknown } | { ok: false; error: ApiError };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Lit l'enveloppe de réponse d'EmDash : `{ data }` ou `{ error: { code, details } }`. */
export function readResponse(ok: boolean, body: unknown): ApiResult {
  if (ok && isRecord(body)) return { ok: true, data: body["data"] };
  const error = isRecord(body) && isRecord(body["error"]) ? body["error"] : {};
  return {
    ok: false,
    error: {
      code: typeof error["code"] === "string" ? error["code"] : "UNKNOWN",
      details: isRecord(error["details"]) ? error["details"] : {},
    },
  };
}

export async function sendMessage(payload: unknown): Promise<ApiResult> {
  try {
    const response = await fetch("/_emdash/api/plugins/messages/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-EmDash-Request": "1" },
      body: JSON.stringify(payload),
    });
    return readResponse(response.ok, await response.json());
  } catch {
    return { ok: false, error: { code: "NETWORK", details: {} } };
  }
}

export function readFields(form: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(form)].map(([key, value]) => [key, typeof value === "string" ? value : ""]),
  );
}

/** Affiche les erreurs sous leur champ et place le curseur sur la première. */
export function showFieldErrors(form: HTMLFormElement, errors: unknown): boolean {
  const messages = isRecord(errors) ? errors : {};
  let first: HTMLElement | undefined;
  for (const slot of form.querySelectorAll<HTMLElement>("[data-error-for]")) {
    const field = slot.dataset["errorFor"] ?? "";
    const control = form.elements.namedItem(field);
    const message = messages[field];
    slot.textContent = typeof message === "string" ? message : "";
    if (!(control instanceof HTMLElement)) continue;
    control.removeAttribute("aria-invalid");
    if (typeof message === "string") {
      control.setAttribute("aria-invalid", "true");
      first ??= control;
    }
  }
  first?.focus();
  return first !== undefined;
}

/** Identifiant unique, y compris sans HTTPS, où `crypto.randomUUID` n'existe pas. */
export function uuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  // Version 4, variante standard.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/**
 * Garde le même identifiant tant que la demande est identique : un second
 * envoi après une coupure réseau ne crée pas de doublon.
 */
export function createRequestIds(newId: () => string = uuid) {
  let last: { payload: string; id: string } | undefined;
  return (payload: unknown): string => {
    const serialized = JSON.stringify(payload);
    if (last?.payload !== serialized) last = { payload: serialized, id: newId() };
    return last.id;
  };
}
