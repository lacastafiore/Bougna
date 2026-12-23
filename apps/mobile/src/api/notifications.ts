import type { ReponseNotifications } from '@bougna/shared';
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { api } from './index';
import { pageSuivante } from './location';
import { useSession } from './session';

const CLE_NOTIFICATIONS = ['notifications'];
const CLE_LISTE = [...CLE_NOTIFICATIONS, 'liste'];
const CLE_NON_LUES = [...CLE_NOTIFICATIONS, 'nonLues'];
/** Sans push, la cloche se met à jour toute seule tant que l'application est ouverte. */
const INTERROGATION_MS = 60_000;

const useConnecte = () => useSession((s) => s.statut === 'connecte');

export function useNotifications() {
  const requetes = useQueryClient();
  const connecte = useConnecte();
  // L'onglet reste monté : la liste est relue à chaque ouverture.
  useFocusEffect(
    useCallback(() => {
      void requetes.refetchQueries({ queryKey: CLE_NOTIFICATIONS, type: 'active', stale: true });
    }, [requetes]),
  );
  return useInfiniteQuery({
    queryKey: CLE_LISTE,
    queryFn: ({ pageParam }) =>
      api.appeler<ReponseNotifications>(`/notifications?page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: connecte,
    staleTime: 0,
  });
}

export function useNonLues(): number {
  const connecte = useConnecte();
  const { data } = useQuery({
    queryKey: CLE_NON_LUES,
    queryFn: async () =>
      (await api.appeler<ReponseNotifications>('/notifications?limit=1')).nonLues,
    enabled: connecte,
    refetchInterval: INTERROGATION_MS,
  });
  return connecte ? (data ?? 0) : 0;
}

/** Une seule notification, ou toutes sans identifiant. L'écran change sans attendre. */
export function useMarquerLu() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) =>
      id === undefined
        ? api.appeler<null>('/notifications/read-all', { methode: 'POST' })
        : api.appeler<null>(`/notifications/${id}/read`, { methode: 'PATCH' }),
    onMutate: async (id) => {
      await requetes.cancelQueries({ queryKey: CLE_NOTIFICATIONS });
      requetes.setQueryData<InfiniteData<ReponseNotifications>>(
        CLE_LISTE,
        (liste) =>
          liste && {
            ...liste,
            pages: liste.pages.map((page) => ({
              ...page,
              data: page.data.map((n) =>
                id === undefined || n.id === id ? { ...n, lu: true } : n,
              ),
            })),
          },
      );
      requetes.setQueryData<number>(CLE_NON_LUES, (nombre = 0) =>
        id === undefined ? 0 : Math.max(0, nombre - 1),
      );
    },
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_NOTIFICATIONS }),
  });
}
