/** « a•••@gmail.com » : assez pour reconnaître son adresse, pas pour la lire en entier. */
export function masquerEmail(email: string): string {
  const arobase = email.lastIndexOf('@');
  return `${email.slice(0, Math.min(1, arobase))}•••${email.slice(arobase)}`;
}
