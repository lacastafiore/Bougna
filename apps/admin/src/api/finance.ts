import type {
  ReponseDetailReservationAdmin,
  ReponseDu,
  ReponseNombresVersements,
  ReponsePaginee,
  ReponseRemboursementAdmin,
  ReponseReservationAdmin,
  ReponseTotaux,
  ReponseVersementAdmin,
  StatutRemboursement,
  StatutReservation,
  StatutVersement,
} from '@bougna/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from './index';

export interface Criteres {
  statut?: StatutReservation;
  du?: string;
  au?: string;
  recherche?: string;
  absence?: 'A_DECIDER' | 'EN_ATTENTE';
}

/** Adresse avec ses paramètres, sans ceux qui sont vides. */
function adresse(chemin: string, parametres: object): string {
  const remplis = Object.entries(parametres).filter(([, valeur]) => valeur);
  return `${chemin}?${new URLSearchParams(remplis.map(([cle, valeur]) => [cle, String(valeur)]))}`;
}

const PAR_PAGE = 20;
const ATTENTE_MS = 30_000;
const ACTUALISATION_MS = 60_000;

export function useTransactions(criteres: Criteres, page: number) {
  return useQuery({
    queryKey: ['bookings', 'liste', criteres, page],
    queryFn: () =>
      api.appeler<ReponsePaginee<ReponseReservationAdmin>>(
        adresse('/admin/bookings', { ...criteres, page, limit: PAR_PAGE }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useTotaux(criteres: Criteres) {
  return useQuery({
    queryKey: ['bookings', 'totaux', criteres],
    queryFn: () => api.appeler<ReponseTotaux>(adresse('/admin/bookings/totals', criteres)),
  });
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: ['bookings', 'detail', id],
    queryFn: () => api.appeler<ReponseDetailReservationAdmin>(`/admin/bookings/${id}`),
    // La décision s'ouvre dès que le client répond, ou que son temps est écoulé.
    refetchInterval: ({ state }) =>
      state.data?.decompteAbsence?.decidable === false ? ATTENTE_MS : false,
  });
}

export const exporterTransactions = (criteres: Criteres) =>
  api.appeler<string>(adresse('/admin/bookings/export', criteres), { texte: true });

export function useDus() {
  return useQuery({
    queryKey: ['payouts', 'dus'],
    queryFn: () => api.appeler<ReponseDu[]>('/admin/payouts/due'),
  });
}

/** Ce qui attend la finance : montants dus et échecs que le système ne relance plus. */
export function useNombresVersements(actif = true) {
  const { data } = useQuery({
    queryKey: ['payouts', 'nombres'],
    queryFn: () => api.appeler<ReponseNombresVersements>('/admin/payouts/counts'),
    enabled: actif,
    refetchInterval: ACTUALISATION_MS,
  });
  // Même désactivée, la requête rend ce qu'un autre composant a déjà lu.
  return actif ? data : undefined;
}

export function useVersements(statut: StatutVersement | undefined, page: number) {
  return useQuery({
    queryKey: ['payouts', 'liste', statut, page],
    queryFn: () =>
      api.appeler<ReponsePaginee<ReponseVersementAdmin>>(
        adresse('/admin/payouts', { statut, page, limit: PAR_PAGE }),
      ),
  });
}

export function useRemboursements(statut: StatutRemboursement, page: number) {
  return useQuery({
    queryKey: ['refunds', 'liste', statut, page],
    queryFn: () =>
      api.appeler<ReponsePaginee<ReponseRemboursementAdmin>>(
        adresse('/admin/refunds', { statut, page, limit: PAR_PAGE }),
      ),
  });
}
