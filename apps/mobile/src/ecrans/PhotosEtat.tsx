import type { ReponseEtatDesLieux, ReponseReservation } from '@bougna/shared';
import { usePhotosEtat } from '@/api/etat';
import { trouverEtat } from '@/outils/etat';
import { PhotosPreuves } from './PhotosPreuves';

/** Photos d'un état des lieux ; chacun ajoute et retire les siennes tant que rien n'est accepté. */
export function PhotosEtat({
  reservation,
  type,
  modifiable,
  erreur,
}: {
  reservation: ReponseReservation;
  type: ReponseEtatDesLieux['type'];
  modifiable?: boolean;
  erreur?: string;
}) {
  const { mutate, isPending, error, reset } = usePhotosEtat(reservation.id);
  return (
    <PhotosPreuves
      photos={trouverEtat(reservation, type)?.photos ?? []}
      vuePar={reservation.vuePar}
      modifiable={modifiable}
      erreur={erreur}
      envoi={{
        isPending,
        error,
        reset,
        ajouter: (photo, legende, fini) =>
          mutate({ photo, champs: { type, legende } }, { onSuccess: fini }),
        supprimer: (id, fini) => mutate({ supprimer: id }, { onSettled: fini }),
      }}
    />
  );
}
