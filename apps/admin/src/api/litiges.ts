import type {
  FiltreStatutLitige,
  ReponseDetailLitige,
  ReponseLitigeAdmin,
  ReponsePaginee,
} from '@bougna/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from './index';

export function useLitiges(statut: FiltreStatutLitige, page: number) {
  return useQuery({
    queryKey: ['disputes', 'liste', statut, page],
    queryFn: () =>
      api.appeler<ReponsePaginee<ReponseLitigeAdmin>>(
        `/admin/disputes?${new URLSearchParams({ statut, page: String(page), limit: '20' })}`,
      ),
  });
}

export function useDetailLitige(id: string) {
  return useQuery({
    queryKey: ['disputes', 'detail', id],
    queryFn: () => api.appeler<ReponseDetailLitige>(`/admin/disputes/${id}`),
  });
}
