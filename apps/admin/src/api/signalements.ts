import type {
  ReponseConversationAdmin,
  ReponsePaginee,
  ReponseSignalement,
  StatutSignalement,
} from '@bougna/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from './index';

export function useSignalements(statut: StatutSignalement, page: number) {
  return useQuery({
    queryKey: ['reports', 'liste', statut, page],
    queryFn: () =>
      api.appeler<ReponsePaginee<ReponseSignalement>>(
        `/admin/reports?${new URLSearchParams({ statut, page: String(page), limit: '20' })}`,
      ),
  });
}

/** Chaque lecture est journalisée : ni gardée en mémoire, ni relue sans raison. */
export function useConversation(reservationId: string, page: number) {
  return useQuery({
    queryKey: ['reports', 'conversation', reservationId, page],
    queryFn: () =>
      api.appeler<ReponseConversationAdmin>(
        `/admin/conversations/${reservationId}?${new URLSearchParams({ page: String(page), limit: '50' })}`,
      ),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
