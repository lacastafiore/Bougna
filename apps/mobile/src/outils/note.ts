/** « 4,5 » : une moyenne se lit avec une seule décimale. */
export const formaterNote = (note: number): string =>
  note.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
