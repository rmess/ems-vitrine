const formatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  // 1 200 € plutôt que 1 200,00 €
  trailingZeroDisplay: "stripIfInteger",
});

/** Les montants circulent en centimes entiers pour éviter les erreurs d'arrondi. */
export function eurosToCents(euros: number): number {
  if (!Number.isFinite(euros) || euros < 0) {
    throw new RangeError(`Prix invalide : ${euros}`);
  }
  return Math.round(euros * 100);
}

export function formatCents(cents: number): string {
  return formatter.format(cents / 100);
}
