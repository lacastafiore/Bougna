/**
 * Copie la dernière sauvegarde du serveur sur cet ordinateur, et vérifie la copie.
 * Mode d'emploi : README.md, à côté. À lancer sur l'ordinateur, pas sur le serveur.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const DEPOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FICHIERS = ['base.dump', 'fichiers.tar.gz'];
const NOM = /^\d{8}-\d{6}$/;

// Une seule connexion : la phrase secrète n'est demandée qu'une fois. D'abord le nom, les
// empreintes et les tailles, puis une ligne vide et le contenu des fichiers, à la suite.
const COMMANDE = [
  'set -e',
  'cd /opt/bougna/infra/production/sauvegardes',
  "n=$(ls -1 | grep -E '^[0-9]{8}-[0-9]{6}$' | tail -n 1)",
  'if [ -z $n ]; then echo sauvegarde; echo; exit; fi',
  'cd $n',
  'echo sauvegarde $n',
  `for f in ${FICHIERS.join(' ')}; do echo $(sha256sum $f | cut -c1-64) $(stat -c %s $f); done`,
  'echo',
  `cat ${FICHIERS.join(' ')}`,
].join('; ');

function lireEntete(texte) {
  const [titre, ...lignes] = texte.split('\n');
  const nom = titre.replace('sauvegarde', '').trim();
  const fichiers = lignes.map((ligne, i) => {
    const [empreinte, taille] = ligne.split(' ');
    return { nom: FICHIERS[i], empreinte, taille: Number(taille) };
  });
  if (!NOM.test(nom) || fichiers.length !== FICHIERS.length) {
    throw new Error('Aucune sauvegarde trouvée sur le serveur.');
  }
  return { nom, fichiers };
}

const enMo = (octets) => `${(octets / 1e6).toFixed(1).replace('.', ',')} Mo`;

/** Lit le flux par morceaux : une sauvegarde peut dépasser la mémoire. */
function lecteur(flux) {
  const morceaux = flux[Symbol.asyncIterator]();
  let reste = Buffer.alloc(0);
  const suivant = async () => {
    const { value, done } = await morceaux.next();
    return done ? null : value;
  };
  return {
    async jusquaLigneVide() {
      while (!reste.includes('\n\n')) {
        const morceau = await suivant();
        if (!morceau || reste.length > 10_000) return null;
        reste = Buffer.concat([reste, morceau]);
      }
      const fin = reste.indexOf('\n\n');
      const texte = reste.subarray(0, fin).toString();
      reste = reste.subarray(fin + 2);
      return texte;
    },
    async *octets(taille) {
      while (taille > 0) {
        const morceau = reste.length ? reste : await suivant();
        if (!morceau) throw new Error('La connexion a été coupée avant la fin. Relancez la copie.');
        reste = morceau.subarray(taille);
        const utile = morceau.subarray(0, taille);
        taille -= utile.length;
        yield utile;
      }
    },
  };
}

async function recevoir(flux, destination) {
  const source = lecteur(flux);
  const entete = await source.jusquaLigneVide();
  if (entete === null) return null;
  const { nom, fichiers } = lireEntete(entete);
  const final = path.join(destination, nom);
  if (existsSync(final)) return { nom, final, dejaLa: true };

  const provisoire = path.join(destination, `.en-cours-${nom}`);
  await rm(provisoire, { recursive: true, force: true });
  await mkdir(provisoire);
  try {
    const total = fichiers.reduce((somme, { taille }) => somme + taille, 0);
    console.log(`Copie de la sauvegarde ${nom} (${enMo(total)})…`);
    for (const { nom: fichier, empreinte, taille } of fichiers) {
      const calcul = createHash('sha256');
      const cible = await open(path.join(provisoire, fichier), 'wx');
      try {
        for await (const morceau of source.octets(taille)) {
          calcul.update(morceau);
          await cible.writeFile(morceau);
        }
        await cible.sync();
      } finally {
        await cible.close();
      }
      if (calcul.digest('hex') !== empreinte) {
        throw new Error(`${fichier} est abîmé. Relancez la copie.`);
      }
    }
    // Le vrai nom seulement à la fin : un dossier présent est toujours une copie complète.
    await rename(provisoire, final);
  } catch (erreur) {
    await rm(provisoire, { recursive: true, force: true });
    throw erreur;
  }
  return { nom, final, dejaLa: false };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      serveur: { type: 'string', default: 'root@api.bougna.co' },
      cle: { type: 'string', default: path.join(homedir(), '.ssh', 'bougna_vps') },
      port: { type: 'string', default: '22' },
    },
  });
  if (positionals.length !== 1) {
    throw new Error('Précisez un dossier : node infra/production/copier-sauvegarde.mjs <dossier>');
  }
  const destination = path.resolve(positionals[0]);
  // Le dépôt est public : aucune donnée personnelle ne doit s'y trouver.
  const depuisDepot = path.relative(DEPOT, destination);
  if (!depuisDepot.startsWith('..') && !path.isAbsolute(depuisDepot)) {
    throw new Error('Choisissez un dossier en dehors du projet.');
  }
  if (!existsSync(values.cle)) throw new Error(`Clé de connexion introuvable : ${values.cle}`);
  await mkdir(destination, { recursive: true });

  const ssh = spawn(
    'ssh',
    ['-i', values.cle, '-p', values.port, '-o', 'ConnectTimeout=20', values.serveur, COMMANDE],
    { stdio: ['inherit', 'pipe', 'inherit'] },
  );
  const fin = new Promise((resolve, reject) => {
    ssh.on('error', reject);
    ssh.on('close', resolve);
  });
  fin.catch(() => {});
  let resultat;
  try {
    resultat = await recevoir(ssh.stdout, destination);
  } finally {
    ssh.kill();
  }
  if (!resultat) {
    await fin;
    throw new Error('Rien reçu du serveur. Vérifiez la connexion et la phrase secrète.');
  }

  const { nom, final, dejaLa } = resultat;
  console.log(dejaLa ? `✓ Déjà copiée : ${final}` : `✓ Copie complète et vérifiée : ${final}`);
  const copies = (await readdir(destination)).filter((dossier) => NOM.test(dossier));
  console.log(`${copies.length} sauvegarde(s) dans ce dossier.`);

  const [, annee, mois, jour, heure, minute] = nom.match(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)/);
  const age = (Date.now() - Date.UTC(annee, mois - 1, jour, heure, minute)) / 3_600_000;
  if (age > 48) {
    console.log(
      `⚠ Elle a ${Math.floor(age / 24)} jours : la sauvegarde de chaque nuit semble arrêtée.`,
    );
  }
}

main().catch((erreur) => {
  console.error(`✗ ${erreur.message}`);
  process.exitCode = 1;
});
