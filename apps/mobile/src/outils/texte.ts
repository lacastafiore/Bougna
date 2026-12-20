/** Sans accent ni majuscule : « Citroën » se trouve aussi en tapant « citroen ». */
export const simplifier = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** « +24177000001 » s'affiche « +241 77 00 00 01 ». */
export const afficherTelephone = (numero: string): string =>
  numero.replace(/^(\+241)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
