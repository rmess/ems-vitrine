import { advise } from "../lib/advice";

/** Guide de l'accueil : l'offre conseillée suit les cases cochées. */
const guide = document.querySelector<HTMLElement>("[data-guide]");

guide?.addEventListener("change", () => {
  const chosen = [...guide.querySelectorAll<HTMLInputElement>("input:checked")];
  const { start, next } = advise(chosen.map(({ value }) => value));
  for (const node of guide.querySelectorAll<HTMLElement>("[data-advice]")) {
    node.hidden = node.dataset["advice"] !== start;
  }
  for (const node of guide.querySelectorAll<HTMLElement>("[data-next]")) {
    node.hidden = node.dataset["next"] !== next;
  }
});
