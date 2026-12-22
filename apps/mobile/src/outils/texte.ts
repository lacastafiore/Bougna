/**
 * Sans accent, majuscule, espace ni tiret : « Nzeng-Ayong » se trouve en tapant
 * « nzeng ayong », et « PK 5 » en tapant « pk5 ».
 */
export const simplifier = (texte: string) =>
  texte
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** « +24177000001 » s'affiche « +241 77 00 00 01 ». */
export const afficherTelephone = (numero: string): string =>
  numero.replace(/^(\+241)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
