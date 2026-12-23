import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { CLE_NOTIFICATIONS, ouvrirLien, useMarquerLu } from '@/api/notifications';
import { choisirEspace, useSession } from '@/api/session';
import { enregistrerTelephone, usePush } from '@/api/telephone';
import { estPageLoueur } from '@/outils/notifications';
import { ecouterPush } from '@/outils/push';

/** Tant qu'un compte est connecté : enregistre le téléphone et ouvre les notifications touchées. */
export function SuiviPush() {
  const router = useRouter();
  const requetes = useQueryClient();
  const { mutate: marquerLu } = useMarquerLu();
  const page = usePathname();
  const espace = useSession((s) => s.espace);
  const [lien, setLien] = useState<string | null>(null);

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
          if (__DEV__) console.info('Notification touchée :', lien);
          setLien(lien);
        },
        () => void requetes.invalidateQueries({ queryKey: CLE_NOTIFICATIONS }),
      ),
    [requetes, marquerLu],
  );

  useEffect(() => {
    if (!lien) return;
    // Dans l'espace loueur, l'accueil renvoie vers « Annonces » : ouvrir la page avant
    // la fin de ce renvoi la ferait aussitôt remplacer.
    if (page === '/' && (espace === 'loueur' || estPageLoueur(lien))) {
      if (espace !== 'loueur') void choisirEspace('loueur');
      return;
    }
    setLien(null);
    void ouvrirLien(router, lien);
  }, [lien, page, espace, router]);
  return null;
}
