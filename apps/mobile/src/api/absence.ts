import type { ReponseAbsenceSaisie, ReponseReservation } from '@bougna/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './index';
import { CLE_RESERVATIONS } from './location';

type Action =
  /** Loueur : le client n'est pas venu, ou il est finalement arrivé. */
  | { action: 'signaler' | 'retirer' }
  /** Client : « J'arrive », ou contestation. */
  | ({ action: 'repondre' } & ReponseAbsenceSaisie);

/** Client absent au départ. La réponse contient la réservation à jour. */
export function useAbsence(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (demande: Action): Promise<ReponseReservation> => {
      switch (demande.action) {
        case 'signaler':
          return api.appeler(`/owner/bookings/${id}/no-show`, { methode: 'POST' });
        case 'retirer':
          return api.appeler(`/owner/bookings/${id}/no-show`, { methode: 'DELETE' });
        case 'repondre': {
          const { reponse, texte } = demande;
          return api.appeler(`/bookings/${id}/no-show/answer`, {
            methode: 'POST',
            corps: { reponse, texte },
          });
        }
      }
    },
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_RESERVATIONS }),
  });
}
