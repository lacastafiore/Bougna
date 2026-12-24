import type {
  AvisSaisi,
  ReponseAvisPublics,
  ReponseAvisRecus,
  ReponseReservation,
} from '@bougna/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Espace } from './espace';
import { api } from './index';
import { CLE_RESERVATIONS, pageSuivante } from './location';

const CLE_AVIS = ['avis'];
const PAR_PAGE = 5;

/** Donne ou corrige un avis. La réponse contient la réservation à jour. */
export function useDonnerAvis(reservationId: string) {
  const requetes = useQueryClient();
  const detail = [...CLE_RESERVATIONS, 'detail', reservationId];
  return useMutation({
    mutationFn: ({ avis, modifier }: { avis: AvisSaisi; modifier: boolean }) =>
      api.appeler<ReponseReservation>(`/bookings/${reservationId}/reviews`, {
        methode: modifier ? 'PATCH' : 'POST',
        corps: avis,
      }),
    onSuccess: (reservation) => {
      requetes.setQueryData(detail, reservation);
      // Les listes affichent « Laisser un avis ».
      void requetes.invalidateQueries({ queryKey: CLE_RESERVATIONS });
    },
    // Délai passé, ou avis déjà relu par Bougna.
    onError: () => {
      void requetes.invalidateQueries({ queryKey: detail });
    },
  });
}

export function useRepondreAvis() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: ({ id, texte }: { id: string; texte: string }) =>
      api.appeler<null>(`/reviews/${id}/reply`, { methode: 'POST', corps: { texte } }),
    onSettled: () =>
      Promise.all(
        [CLE_RESERVATIONS, CLE_AVIS].map((queryKey) => requetes.invalidateQueries({ queryKey })),
      ),
  });
}

/** Avis lus par tous sur un véhicule. */
export const useAvisVehicule = (id: string) =>
  useInfiniteQuery({
    queryKey: [...CLE_AVIS, 'vehicule', id],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponseAvisPublics>(
        `/vehicles/${id}/reviews?page=${pageParam}&limit=${PAR_PAGE}`,
        { publique: true },
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
  });

/** Avis des loueurs sur le client d'une réservation reçue. */
export const useAvisClient = (reservationId: string) =>
  useInfiniteQuery({
    queryKey: [...CLE_AVIS, 'client', reservationId],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponseAvisPublics>(
        `/owner/bookings/${reservationId}/client-reviews?page=${pageParam}&limit=${PAR_PAGE}`,
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
  });

export const useAvisRecus = (vue: Espace) =>
  useInfiniteQuery({
    queryKey: [...CLE_AVIS, 'recus', vue],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponseAvisRecus>(`/me/reviews?vue=${vue}&page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
  });
