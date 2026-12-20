/** Sans accent ni majuscule : « Citroën » se trouve aussi en tapant « citroen ». */
export const simplifier = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
