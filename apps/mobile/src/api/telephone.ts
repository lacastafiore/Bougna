import { create } from 'zustand';
import { Platform } from 'react-native';
import { effacerPush, preparerPush } from '@/outils/push';
import type { EtatPush } from '@/outils/push.types';
import { stockage } from '@/outils/stockage';
import { api } from './index';

const CLE_PUSH = 'bougna.push';

export const usePush = create<{ statut: EtatPush['statut'] }>(() => ({ statut: 'indisponible' }));

/** À chaque ouverture : le jeton peut changer, et le téléphone suit le compte connecté. */
export async function enregistrerTelephone(
  demander: boolean,
  encoreConnecte: () => boolean,
): Promise<void> {
  try {
    const etat = await preparerPush(demander);
    usePush.setState({ statut: etat.statut });
    if (etat.statut !== 'actif' || !encoreConnecte()) return;
    await stockage.ecrire(CLE_PUSH, etat.jeton);
    await api.appeler<null>('/me/devices', {
      methode: 'POST',
      corps: { plateforme: Platform.OS === 'ios' ? 'IOS' : 'ANDROID', pushToken: etat.jeton },
    });
  } catch (erreur) {
    // Sans réseau ou sans services Google : la cloche et les emails restent, on réessaiera.
    if (__DEV__) console.warn('Notifications du téléphone :', erreur);
  }
}

/** Avant la déconnexion. Un échec ne l'empêche pas : le compte suivant reprendra ce jeton. */
export async function retirerTelephone(): Promise<void> {
  try {
    await effacerPush();
    const pushToken = await stockage.lire(CLE_PUSH);
    if (!pushToken) return;
    await api.appeler<null>('/me/devices', { methode: 'DELETE', corps: { pushToken } });
    await stockage.effacer(CLE_PUSH);
  } catch (erreur) {
    if (__DEV__) console.warn('Notifications du téléphone :', erreur);
  }
}
