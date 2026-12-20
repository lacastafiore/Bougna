import type { Connexion, ReponseMoi, ReponseSession } from '@bougna/shared';
import { create } from 'zustand';
import { estAgent } from '@/outils/acces';
import { ErreurApi } from './client';
import { api, clientRequetes } from './index';

interface EtatSession {
  /** « injoignable » : l'API n'a pas pu dire si une session existe. */
  statut: 'chargement' | 'injoignable' | 'visiteur' | 'aVerifier' | 'connecte';
  moi: ReponseMoi | null;
  /** « aVerifier » : le téléphone n'est pas encore associé, il faut l'activer. */
  activer: boolean;
  /** Raison affichée sur la page de connexion. */
  motif: 'expiree' | 'sansAcces' | null;
}

export const useSession = create<EtatSession>(() => ({
  statut: 'chargement',
  moi: null,
  activer: false,
  motif: null,
}));

/** Se déconnecter ferme aussi les autres onglets : ils affichent des pièces d'identité. */
const onglets =
  typeof window === 'undefined' ? null : new BroadcastChannel('bougna.admin.deconnexion');
if (onglets) {
  onglets.onmessage = () => {
    api.oublier();
    redevenirVisiteur(null);
  };
}

function redevenirVisiteur(motif: EtatSession['motif']): void {
  useSession.setState({ statut: 'visiteur', moi: null, motif });
  // Rien ne doit rester à l'écran du compte suivant.
  clientRequetes.clear();
}

/** Un client ou un loueur a un compte valable, mais rien à faire ici. */
function accueillir({ utilisateur, doubleAuthentification }: ReponseSession): void {
  if (!estAgent(utilisateur.roles)) {
    void api.deconnecter().catch(() => api.oublier());
    return redevenirVisiteur('sansAcces');
  }
  if (useSession.getState().moi?.id !== utilisateur.id) clientRequetes.clear();
  const validee = doubleAuthentification === 'VALIDEE';
  useSession.setState({
    statut: validee ? 'connecte' : 'aVerifier',
    moi: validee ? utilisateur : null,
    activer: doubleAuthentification === 'A_ACTIVER',
    motif: null,
  });
}

/** Session rendue par la double authentification : elle remplace la précédente. */
export const adopterSession = (session: ReponseSession): void => api.adopter(session);
export const entrer = accueillir;

api.surRenouvellement = accueillir;
api.surExpiration = () => {
  // Sans session au départ, il n'y a rien à expliquer.
  const { statut } = useSession.getState();
  redevenirVisiteur(statut === 'connecte' || statut === 'aVerifier' ? 'expiree' : null);
};

/** À l'ouverture de la page : reprend la session du cookie, s'il y en a une. */
export async function demarrerSession(): Promise<void> {
  useSession.setState({ statut: 'chargement' });
  try {
    await api.renouveler();
  } catch (erreur) {
    if (erreur instanceof ErreurApi && erreur.statut === 401) return;
    useSession.setState({ statut: 'injoignable' });
  }
}

export async function ouvrirSession(saisie: Connexion): Promise<void> {
  const session = await api.appeler<ReponseSession>('/auth/login', {
    methode: 'POST',
    corps: saisie,
    publique: true,
  });
  api.adopter(session);
  accueillir(session);
}

export async function fermerSession(): Promise<void> {
  await api.deconnecter();
  redevenirVisiteur(null);
  onglets?.postMessage('');
}
