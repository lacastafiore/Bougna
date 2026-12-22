import type { CreationLitige, ReponseReservation } from '@bougna/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ajouterFichier, type FichierChoisi } from '@/outils/fichiers';
import { api } from './index';
import { CLE_RESERVATIONS } from './location';

type Action =
  | { action: 'ouvrir'; litige: CreationLitige }
  | { action: 'ecrire'; litigeId: string; texte: string }
  | { action: 'photo'; litigeId: string; photo: FichierChoisi; legende?: string };

/** Problème signalé sur une location. Chaque réponse contient la réservation à jour. */
export function useLitige(reservationId: string) {
  const requetes = useQueryClient();
  const detail = [...CLE_RESERVATIONS, 'detail', reservationId];
  return useMutation({
    mutationFn: (demande: Action): Promise<ReponseReservation> => {
      const chemin = `/bookings/${reservationId}/disputes`;
      switch (demande.action) {
        case 'ouvrir':
          return api.appeler(chemin, { methode: 'POST', corps: demande.litige });
        case 'ecrire':
          return api.appeler(`${chemin}/${demande.litigeId}/messages`, {
            methode: 'POST',
            corps: { texte: demande.texte },
          });
        case 'photo': {
          const corps = new FormData();
          if (demande.legende) corps.append('legende', demande.legende);
          ajouterFichier(corps, 'fichier', demande.photo);
          return api.appeler(`${chemin}/${demande.litigeId}/photos`, { methode: 'POST', corps });
        }
      }
    },
    onSuccess: (reservation, { action }) => {
      requetes.setQueryData(detail, reservation);
      // Les listes affichent « Litige en cours ».
      if (action === 'ouvrir') void requetes.invalidateQueries({ queryKey: CLE_RESERVATIONS });
    },
    // Clos ou ouvert par l'autre partie entre-temps.
    onError: () => {
      void requetes.invalidateQueries({ queryKey: detail });
    },
  });
}
