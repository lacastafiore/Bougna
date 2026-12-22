import type { PhotoEtatSaisie, ReponseReservation } from '@bougna/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ajouterFichier, type FichierChoisi } from '@/outils/fichiers';
import type { EtatDepartSaisi } from '@bougna/shared';
import { api } from './index';
import { CLE_RESERVATIONS } from './location';

type Action =
  /** Loueur : état des lieux rempli. */
  | { action: 'remplir'; etat: EtatDepartSaisi }
  /** Client : accord sur l'état des lieux qu'il a lu. */
  | { action: 'accepter'; etatVuLe: string; remarques?: string }
  | { action: 'corriger'; motif: string };

/** US-LOU-05 : remise du véhicule, par le loueur puis par le client. */
export function useRemise(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (demande: Action): Promise<ReponseReservation> => {
      switch (demande.action) {
        case 'remplir':
          return api.appeler(`/owner/bookings/${id}/checkin`, {
            methode: 'POST',
            corps: demande.etat,
          });
        case 'accepter': {
          const { etatVuLe, remarques } = demande;
          return api.appeler(`/bookings/${id}/checkin`, {
            methode: 'POST',
            corps: { etatVuLe, remarques },
          });
        }
        case 'corriger':
          return api.appeler(`/bookings/${id}/checkin/correction`, {
            methode: 'POST',
            corps: { motif: demande.motif },
          });
      }
    },
    // Après un refus aussi : l'autre partie vient peut-être de changer l'état des lieux.
    // Sans attendre la relecture : elle change d'écran, et l'appelant doit d'abord conclure.
    onSettled: () => {
      void requetes.invalidateQueries({ queryKey: CLE_RESERVATIONS });
    },
  });
}

/** Ajoute ou retire une photo. La réponse contient la réservation à jour. */
export function usePhotosEtat(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (
      demande: { photo: FichierChoisi; champs: PhotoEtatSaisie } | { supprimer: string },
    ): Promise<ReponseReservation> => {
      if ('supprimer' in demande) {
        return api.appeler(`/bookings/${id}/photos/${demande.supprimer}`, { methode: 'DELETE' });
      }
      const corps = new FormData();
      corps.append('type', demande.champs.type);
      if (demande.champs.legende) corps.append('legende', demande.champs.legende);
      ajouterFichier(corps, 'fichier', demande.photo);
      return api.appeler(`/bookings/${id}/photos`, { methode: 'POST', corps });
    },
    onSuccess: (reservation) =>
      requetes.setQueryData([...CLE_RESERVATIONS, 'detail', id], reservation),
    onError: () => requetes.invalidateQueries({ queryKey: [...CLE_RESERVATIONS, 'detail', id] }),
  });
}
