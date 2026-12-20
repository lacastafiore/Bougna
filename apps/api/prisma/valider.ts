/**
 * Joue le rôle du back-office tant qu'il n'existe pas (ÉTAPE 6) : valide les
 * pièces d'identité et les annonces en attente, puis verse ce qui est dû aux
 * loueurs. Passe par l'API locale, donc par les mêmes contrôles que les agents.
 *
 * Lancer : pnpm dev:valider, avec l'API démarrée (pnpm dev:api).
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { JwtService } from '@nestjs/jwt';
import type {
  ReponseAnnonceModeration,
  ReponseDetailKyc,
  ReponseDetailModeration,
  ReponseDossierKyc,
  ReponseDu,
  ReponseDocument,
  ReponsePaginee,
  ReponseSession,
  ReponseVersementAdmin,
} from '@bougna/shared';

const fichierEnv = resolve(__dirname, '../../../.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

if (process.env.NODE_ENV === 'production') {
  throw new Error('Cette commande valide sans contrôle : jamais en production.');
}
const motDePasse = process.env.SEED_MOT_DE_PASSE;
if (!motDePasse) throw new Error('SEED_MOT_DE_PASSE doit être défini (voir .env.example).');

/** Toujours cet ordinateur : la commande ne peut pas viser un autre serveur. */
const ADRESSE = `http://localhost:${process.env.API_PORT ?? '3000'}/api/v1`;

let jeton = '';

async function appeler<T>(chemin: string, corps?: object): Promise<T> {
  const reponse = await fetch(`${ADRESSE}${chemin}`, {
    method: corps ? 'POST' : 'GET',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': randomUUID(),
      ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
    },
    body: corps && JSON.stringify(corps),
  }).catch(() => {
    throw new Error(`L'API ne répond pas sur ${ADRESSE}. Lancez d'abord : pnpm dev:api`);
  });
  const texte = await reponse.text();
  const contenu: unknown = texte ? JSON.parse(texte) : null;
  if (!reponse.ok) throw new Error((contenu as { message: string }).message);
  return contenu as T;
}

const enAttente = (documents: ReponseDocument[]) =>
  documents.filter(({ statut }) => statut === 'EN_ATTENTE');

/** Un dossier refusé par l'API n'empêche pas de traiter les suivants. */
async function tenter(nom: string, action: () => Promise<string>): Promise<void> {
  try {
    console.log(`✓ ${nom} : ${await action()}`);
  } catch (erreur) {
    console.log(`✗ ${nom} : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    process.exitCode = 1;
  }
}

async function main(): Promise<void> {
  const session = await appeler<ReponseSession>('/auth/login', {
    identifiant: 'admin@bougna.test',
    motDePasse,
  });
  // Pas de téléphone ici : le jeton de l'administrateur de test est signé sur place.
  jeton = new JwtService({ secret: process.env.JWT_SECRET }).sign(
    { sub: session.utilisateur.id, mfa: true },
    { expiresIn: '15m' },
  );

  const kyc = await appeler<ReponsePaginee<ReponseDossierKyc>>('/admin/kyc?limit=50');
  for (const { utilisateurId, prenom, nom } of kyc.data) {
    await tenter(`Identité de ${prenom} ${nom}`, async () => {
      const { documents } = await appeler<ReponseDetailKyc>(`/admin/kyc/${utilisateurId}`);
      const [piece] = enAttente(documents).filter(({ type }) => type === 'PIECE_IDENTITE');
      if (!piece) throw new Error('aucune pièce à valider.');
      await appeler(`/admin/kyc/${utilisateurId}/approve`, { documentId: piece.id });
      return 'validée';
    });
  }

  const annonces = await appeler<ReponsePaginee<ReponseAnnonceModeration>>(
    '/admin/vehicles?limit=50',
  );
  for (const { id, marque, modele, statut } of annonces.data) {
    await tenter(`Annonce ${marque} ${modele}`, async () => {
      const annonce = await appeler<ReponseDetailModeration>(`/admin/vehicles/${id}`);
      const documentIds = enAttente(annonce.documents).map((document) => document.id);
      if (statut === 'EN_MODERATION') {
        await appeler(`/admin/vehicles/${id}/approve`, { documentIds });
        return 'publiée';
      }
      // Déjà publiée : seuls ses documents renouvelés attendent.
      for (const documentId of documentIds) {
        await appeler(`/admin/vehicles/${id}/documents/${documentId}/approve`, {});
      }
      return `${documentIds.length} document(s) validé(s)`;
    });
  }

  const dus = await appeler<ReponseDu[]>('/admin/payouts/due');
  for (const { loueur, montant } of dus) {
    await tenter(`Versement de ${montant} FCFA à ${loueur.nom}`, async () => {
      const versement = await appeler<ReponseVersementAdmin>('/admin/payouts', {
        loueurId: loueur.id,
        montantAttendu: montant,
      });
      return versement.statut;
    });
  }
  if (kyc.data.length + annonces.data.length + dus.length === 0) console.log('Rien à valider.');
}

main().catch((erreur: unknown) => {
  console.error(erreur instanceof Error ? erreur.message : erreur);
  process.exitCode = 1;
});
