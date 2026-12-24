/**
 * Compresse une fois pour toutes les fichiers texte de l'application web, au niveau le
 * plus fort : moins d'octets à télécharger, et aucun calcul à chaque visite.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const dossier = process.argv[2];
if (!dossier) throw new Error('Usage : node compresser.mjs <dossier>');

for (const nom of readdirSync(dossier, { recursive: true })) {
  if (!/\.(js|css|html|json|svg|ttf)$/.test(nom)) continue;
  const chemin = join(dossier, nom);
  const contenu = readFileSync(chemin);
  const options = { params: { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY } };
  writeFileSync(`${chemin}.br`, brotliCompressSync(contenu, options));
  writeFileSync(`${chemin}.gz`, gzipSync(contenu, { level: 9 }));
}
