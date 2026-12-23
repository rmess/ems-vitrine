import { MAX_QUANTITY, summarize, type CartLine, type CatalogueOffer } from "../lib/cart";
import { formatCents } from "../lib/money";
import { clear, readCart, subscribe, update } from "./cart-store";
import { createRequestIds, post, readFields, showFieldErrors } from "./form";

const ERRORS: Record<string, string> = {
  OFFER_UNAVAILABLE:
    "Une offre de votre panier n'est plus disponible. Rechargez la page pour mettre le panier à jour.",
  PRICE_CHANGED: "Un prix vient de changer. Rechargez la page pour voir le nouveau total.",
  NETWORK: "La connexion a échoué. Vérifiez votre réseau, puis renvoyez la demande.",
};
const DEFAULT_ERROR = "La demande n'a pas pu être enregistrée. Réessayez dans un instant.";

function find<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Élément manquant : ${selector}`);
  return element;
}

function quantityButton(line: CartLine, step: 1 | -1): HTMLButtonElement {
  const button = document.createElement("button");
  const removing = step === -1 && line.quantity === 1;
  button.type = "button";
  button.dataset["slug"] = line.slug;
  button.dataset["step"] = String(step);
  button.textContent = step === 1 ? "+" : removing ? "×" : "−";
  button.disabled = step === 1 && line.quantity >= MAX_QUANTITY;
  button.setAttribute(
    "aria-label",
    `${step === 1 ? "Ajouter un" : removing ? "Supprimer" : "Retirer un"} : ${line.title}`,
  );
  button.addEventListener("click", () => update(line.slug, line.quantity + step));
  return button;
}

function renderLine(line: CartLine): HTMLLIElement {
  const item = document.createElement("li");
  item.className = "cart-line";

  const description = document.createElement("div");
  const link = document.createElement("a");
  link.href = `/boutique/${line.slug}`;
  link.textContent = line.title;
  const unit = document.createElement("p");
  unit.className = "unit";
  unit.textContent = `${formatCents(line.priceCents)} l'unité`;
  description.append(link, unit);

  const quantity = document.createElement("div");
  quantity.className = "quantity";
  const value = document.createElement("output");
  value.textContent = String(line.quantity);
  quantity.append(quantityButton(line, -1), value, quantityButton(line, 1));

  const sum = document.createElement("p");
  sum.className = "sum";
  sum.textContent = formatCents(line.totalCents);

  item.append(description, quantity, sum);
  return item;
}

function start(page: HTMLElement): void {
  const catalogue = JSON.parse(page.dataset["catalogue"] ?? "[]") as CatalogueOffer[];
  const heading = find(document, "#titre");
  const empty = find(page, "[data-empty]");
  const filled = find(page, "[data-filled]");
  const done = find(page, "[data-done]");
  const lines = find(page, "[data-lines]");
  const form = find<HTMLFormElement>(page, "[data-order-form]");
  const formError = find(form, "[data-form-error]");
  const submit = find<HTMLButtonElement>(form, "button[type=submit]");
  const requestId = createRequestIds();
  let completed = false;

  subscribe((cart) => {
    if (completed) return;
    const summary = summarize(cart, catalogue);
    if (summary.unavailable.length > 0) {
      find(page, "[data-notice]").textContent =
        "Une offre qui n'est plus proposée a été retirée de votre panier.";
      // Chaque retrait déclenche un nouvel affichage, jusqu'à un panier à jour.
      const [slug] = summary.unavailable;
      if (slug) update(slug, 0);
      return;
    }

    const focused = document.activeElement;
    const { slug, step } = focused instanceof HTMLElement ? focused.dataset : {};
    lines.replaceChildren(...summary.lines.map(renderLine));
    find(page, "[data-total]").textContent = formatCents(summary.totalCents);
    empty.hidden = summary.count > 0;
    filled.hidden = summary.count === 0;

    // Les boutons sont recréés : on rend le focus à celui qui vient d'être utilisé.
    if (slug && step) {
      const button = [...lines.querySelectorAll<HTMLButtonElement>("button")].find(
        ({ dataset, disabled }) =>
          !disabled && dataset["slug"] === slug && dataset["step"] === step,
      );
      (button ?? heading).focus();
    }
  });

  async function send(): Promise<void> {
    const summary = summarize(readCart(), catalogue);
    const payload = {
      ...readFields(form),
      items: summary.lines.map(({ slug, quantity }) => ({ slug, quantity })),
      expectedTotalCents: summary.totalCents,
    };
    const result = await post("commander", { ...payload, requestId: requestId(payload) });
    if (!result.ok) {
      const shown = showFieldErrors(form, result.error.details["fields"]);
      formError.textContent = shown ? "" : (ERRORS[result.error.code] ?? DEFAULT_ERROR);
      return;
    }

    const { reference, totalCents } = result.data as { reference: string; totalCents: number };
    completed = true;
    clear();
    form.reset();
    find(page, "[data-reference]").textContent = reference;
    find(page, "[data-done-total]").textContent = formatCents(totalCents);
    filled.hidden = true;
    done.hidden = false;
    heading.textContent = "Demande envoyée";
    heading.focus();
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    formError.textContent = "";
    void send().finally(() => {
      submit.disabled = false;
    });
  });
}

const page = document.querySelector<HTMLElement>("[data-cart-page]");
if (page) start(page);
