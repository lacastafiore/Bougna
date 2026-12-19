/** Navigateur : téléchargement habituel. */
export async function partagerCsv(nom: string, contenu: string): Promise<void> {
  const adresse = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nom;
  lien.click();
  // Laisse au navigateur le temps de commencer la lecture.
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
}
