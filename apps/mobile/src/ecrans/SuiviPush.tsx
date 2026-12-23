import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { CLE_NOTIFICATIONS, ouvrirLien, useMarquerLu } from '@/api/notifications';
import { useSession } from '@/api/session';
import { enregistrerTelephone, usePush } from '@/api/telephone';
import { ecouterPush } from '@/outils/push';

/** Tant qu'un compte est connecté : enregistre le téléphone et ouvre les notifications touchées. */
export function SuiviPush() {
  const router = useRouter();
  const requetes = useQueryClient();
  const { mutate: marquerLu } = useMarquerLu();

  useEffect(() => {
    let monte = true;
    const encoreConnecte = () => monte && useSession.getState().statut === 'connecte';
    void enregistrerTelephone(true, encoreConnecte);
    // Au retour des réglages du téléphone, où l'autorisation a pu être donnée.
    const abonnement = AppState.addEventListener('change', (etat) => {
      if (etat === 'active' && usePush.getState().statut === 'refuse') {
        void enregistrerTelephone(false, encoreConnecte);
      }
    });
    return () => {
      monte = false;
      abonnement.remove();
    };
  }, []);

  useEffect(
    () =>
      ecouterPush(
        ({ id, lien }) => {
          if (id) marquerLu(id);
          if (lien) void ouvrirLien(router, lien);
        },
        () => void requetes.invalidateQueries({ queryKey: CLE_NOTIFICATIONS }),
      ),
    [router, requetes, marquerLu],
  );
  return null;
}
