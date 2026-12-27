import type { ReponseConversations, ReponseEchanges, ReponseMessage } from '@bougna/shared';
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import type { Espace } from './espace';
import { api } from './index';
import { CLE_RESERVATIONS, pageSuivante } from './location';
import { CLE_NOTIFICATIONS } from './notifications';
import { useSession } from './session';

const CLE_MESSAGERIE = ['messagerie'];
const CLE_CONVERSATIONS = [...CLE_MESSAGERIE, 'liste'];
const CLE_NON_LUS = [...CLE_MESSAGERIE, 'nonLus'];
const cleEchanges = (reservationId: string) => [...CLE_MESSAGERIE, 'echanges', reservationId];
/** Conversation à l'écran : la réponse arrive sans rien toucher. */
const INTERROGATION_ECHANGES_MS = 5_000;
const INTERROGATION_LISTE_MS = 30_000;
const PAR_PAGE = 30;

const useConnecte = () => useSession((s) => s.statut === 'connecte');

/** Conversations de l'espace en cours. */
export function useConversations(vue: Espace) {
  const requetes = useQueryClient();
  // L'onglet reste monté : la liste est relue à chaque ouverture.
  useFocusEffect(
    useCallback(() => {
      for (const queryKey of [CLE_CONVERSATIONS, CLE_NON_LUS]) {
        void requetes.refetchQueries({ queryKey, type: 'active', stale: true });
      }
    }, [requetes]),
  );
  return useInfiniteQuery({
    queryKey: [...CLE_CONVERSATIONS, vue],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponseConversations>(`/conversations?vue=${vue}&page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: useConnecte(),
    staleTime: 0,
    gcTime: Infinity,
  });
}

/** Messages non lus de l'espace en cours, pour l'onglet. */
export function useMessagesNonLus(): number {
  const connecte = useConnecte();
  const vue = useSession((s) => s.espace);
  const { data } = useQuery({
    queryKey: [...CLE_NON_LUS, vue],
    queryFn: async () =>
      (await api.appeler<ReponseConversations>(`/conversations?vue=${vue}&limit=1`)).nonLus,
    enabled: connecte,
    refetchInterval: INTERROGATION_LISTE_MS,
  });
  return connecte ? (data ?? 0) : 0;
}

/** Du plus récent au plus ancien. Interrogée seulement quand la conversation est à l'écran. */
export const useEchanges = (reservationId: string, visible: boolean) =>
  useInfiniteQuery({
    queryKey: cleEchanges(reservationId),
    queryFn: ({ pageParam }) =>
      api.appeler<ReponseEchanges>(
        `/bookings/${reservationId}/messages?page=${pageParam}&limit=${PAR_PAGE}`,
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: useConnecte(),
    staleTime: 0,
    gcTime: Infinity,
    refetchInterval: visible ? INTERROGATION_ECHANGES_MS : false,
  });

/** La même clé pour le même envoi : après une coupure, le message ne part pas deux fois. */
export function useEcrire(reservationId: string) {
  const requetes = useQueryClient();
  const queryKey = cleEchanges(reservationId);
  return useMutation({
    mutationFn: ({ texte, cle }: { texte: string; cle: string }) =>
      api.appeler<ReponseMessage>(`/bookings/${reservationId}/messages`, {
        methode: 'POST',
        corps: { texte },
        cle,
      }),
    onSuccess: async (message) => {
      // Une lecture lancée avant l'envoi effacerait le message de l'écran.
      await requetes.cancelQueries({ queryKey });
      requetes.setQueryData<InfiniteData<ReponseEchanges>>(
        queryKey,
        (echanges) =>
          echanges && {
            ...echanges,
            pages: echanges.pages.map((page, rang) =>
              rang === 0 ? { ...page, data: [message, ...page.data] } : page,
            ),
          },
      );
    },
    // Après un refus aussi : la conversation s'est peut-être fermée.
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_MESSAGERIE }),
  });
}

export function useMarquerMessagesLus(reservationId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (jusquA: string) =>
      api.appeler<null>(`/bookings/${reservationId}/messages/read`, {
        methode: 'POST',
        corps: { jusquA },
      }),
    // Les compteurs, et la cloche : la notification du message est lue avec lui.
    onSuccess: () =>
      Promise.all(
        [CLE_MESSAGERIE, CLE_NOTIFICATIONS, CLE_RESERVATIONS].map((queryKey) =>
          requetes.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

export function useSignalerMessage(reservationId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: ({ id, motif }: { id: string; motif: string }) =>
      api.appeler<null>(`/messages/${id}/report`, { methode: 'POST', corps: { motif } }),
    onSettled: () => requetes.invalidateQueries({ queryKey: cleEchanges(reservationId) }),
  });
}
