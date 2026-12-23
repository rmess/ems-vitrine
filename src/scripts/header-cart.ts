import { add, countItems, subscribe } from "./cart-store";

const badge = document.querySelector<HTMLElement>("[data-cart-count]");
const status = document.querySelector<HTMLElement>("[data-cart-status]");

subscribe((cart) => {
  if (badge) badge.textContent = String(countItems(cart));
});

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest<HTMLElement>("[data-add-to-cart]");
  const slug = button?.dataset["addToCart"];
  if (!button || !slug || !status) return;

  add(slug);
  const link = document.createElement("a");
  link.href = "/panier";
  link.textContent = "Voir le panier";
  status.replaceChildren(`${button.dataset["title"] ?? "Offre"} : ajouté au panier. `, link);
});
