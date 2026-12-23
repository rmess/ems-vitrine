import { addToCart, countItems, parseCart, setQuantity, type Cart } from "../lib/cart";

const KEY = "ems-panier";
const CHANGE = "ems-panier:change";

/** Copie de secours quand le navigateur refuse le stockage local. */
let memory: string | null = null;

export function readCart(): Cart {
  try {
    return parseCart(localStorage.getItem(KEY));
  } catch {
    return parseCart(memory);
  }
}

function writeCart(cart: Cart): void {
  memory = JSON.stringify(cart);
  try {
    localStorage.setItem(KEY, memory);
  } catch {
    // Navigation privée ou quota atteint : le panier vit le temps de la page.
  }
  document.dispatchEvent(new Event(CHANGE));
}

export function add(slug: string): void {
  writeCart(addToCart(readCart(), slug));
}

export function update(slug: string, quantity: number): void {
  writeCart(setQuantity(readCart(), slug, quantity));
}

export function clear(): void {
  writeCart({});
}

/** Appelle `listener` tout de suite, puis à chaque changement, y compris depuis un autre onglet. */
export function subscribe(listener: (cart: Cart) => void): void {
  const notify = () => listener(readCart());
  document.addEventListener(CHANGE, notify);
  window.addEventListener("storage", (event) => {
    if (event.key === KEY || event.key === null) notify();
  });
  notify();
}

export { countItems };
