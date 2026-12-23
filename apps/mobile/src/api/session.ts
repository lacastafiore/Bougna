import type { ReponseMoi, ReponseSession } from '@bougna/shared';
import { create } from 'zustand';
import { i18n } from '@/i18n';
import { annoncer, useAnnonce, useRetour } from '@/outils/memoire';
import { effacerPush } from '@/outils/push';
import { stockage } from '@/outils/stockage';
import { api, clientRequetes } from './index';
import { ErreurApi } from './erreurs';
import { type Espace, espaceInitial } from './espace';
import { retirerTelephone } from './telephone';

const CLE_ESPACE = 'bougna.espace';
export const CLE_MOI = ['moi'];

interface EtatSession {
  /** « injoignable » : une session existe mais l'API n'a pas pu la confirmer. */
  statut: 'chargement' | 'injoignable' | 'visiteur' | 'connecte';
  espace: Espace;
}

export const useSession = create<EtatSession>(() => ({ statut: 'chargement', espace: 'client' }));

async function connecter(utilisateur: ReponseMoi): Promise<void> {
  // Une page de l'espace client attend l'utilisateur : le dernier espace ne compte pas.
  const dernier = useRetour.getState().page === '/' ? await stockage.lire(CLE_ESPACE) : 'client';
  const espace = espaceInitial(utilisateur.roles, dernier);
  clientRequetes.setQueryData(CLE_MOI, utilisateur);
  useSession.setState({ statut: 'connecte', espace });
}

function redevenirVisiteur(): void {
  useSession.setState({ statut: 'visiteur', espace: 'client' });
  // Rien ne doit rester à l'écran du compte suivant.
  clientRequetes.clear();
}

api.surExpiration = () => {
  redevenirVisiteur();
  annoncer(i18n.t('connexion.expiree'), false);
};

/** Au lancement : reprend la session gardée sur l'appareil. */
export async function demarrerSession(): Promise<void> {
  useSession.setState({ statut: 'chargement' });
  try {
    if (!(await api.sessionEnregistree())) return redevenirVisiteur();
    await connecter((await api.renouveler()).utilisateur);
  } catch (erreur) {
    if (erreur instanceof ErreurApi && erreur.statut === 401) return;
    useSession.setState({ statut: 'injoignable' });
  }
}

export async function ouvrirSession(session: ReponseSession): Promise<void> {
  clientRequetes.clear();
  await api.adopter(session);
  // « Connectez-vous… » n'a plus lieu d'être.
  useAnnonce.setState({ texte: null });
  await connecter(session.utilisateur);
}

export async function fermerSession(): Promise<void> {
  await retirerTelephone();
  await api.deconnecter();
  redevenirVisiteur();
}

/** Le compte n'existe plus : seule la trace locale reste à effacer. */
export async function oublierSession(): Promise<void> {
  await effacerPush();
  await api.deconnecter().catch(() => api.oublier());
  redevenirVisiteur();
}

export async function choisirEspace(espace: Espace): Promise<void> {
  useSession.setState({ espace });
  await stockage.ecrire(CLE_ESPACE, espace);
}
