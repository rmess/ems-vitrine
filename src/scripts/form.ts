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

export async function post(route: "commander" | "contact", payload: unknown): Promise<ApiResult> {
  try {
    const response = await fetch(`/_emdash/api/plugins/commandes/${route}`, {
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

/**
 * Garde le même identifiant tant que la demande est identique : un second
 * envoi après une coupure réseau ne crée pas de doublon.
 */
export function createRequestIds(newId: () => string = () => crypto.randomUUID()) {
  let last: { payload: string; id: string } | undefined;
  return (payload: unknown): string => {
    const serialized = JSON.stringify(payload);
    if (last?.payload !== serialized) last = { payload: serialized, id: newId() };
    return last.id;
  };
}
