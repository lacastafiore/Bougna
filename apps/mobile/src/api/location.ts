import type {
  ChoixRemplacement,
  CreationReservation,
  EtatReservation,
  InitiationPaiement,
  ReponseDecompte,
  ReponseDevis,
  ReponseFiche,
  ReponsePaginee,
  ReponsePaiement,
  ReponsePeriodes,
  ReponseReferentiels,
  ReponseRemplacement,
  ReponseReservation,
  ReponseResultat,
  ReponseResumeReservation,
} from '@bougna/shared';
import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type Criteres, versParametres } from '@/outils/criteres';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { decalerMois, versInstant } from '@/outils/dates';
import type { Periode } from '@/outils/periode';
import { attendAutrePartie, enAttenteOperateur } from '@/outils/reservation';
import { api } from './index';

export const CLE_REFERENTIELS = ['referentiels'];
export const CLE_RESERVATIONS = ['reservations'];
/** Le prestataire répond en quelques secondes ; le statut ne vient que de l'API (15.1). */
const INTERROGATION_PAIEMENT_MS = 2_500;
const INTERROGATION_RESERVATION_MS = 20_000;

export const pageSuivante = ({ meta: { page, limit, total } }: ReponsePaginee<unknown>) =>
  page * limit < total ? page + 1 : undefined;

export const useReferentiels = () =>
  useQuery({
    queryKey: CLE_REFERENTIELS,
    queryFn: () => api.appeler<ReponseReferentiels>('/references', { publique: true }),
    // Une marque ajoutée par Bougna apparaît à la prochaine ouverture de la liste.
    staleTime: 60_000,
  });

/** US-CLI-01 et 02. */
export function useVehicules(criteres: Criteres | null, limite = 20) {
  const parametres = criteres && versParametres(criteres);
  return useInfiniteQuery({
    queryKey: ['vehicules', parametres, limite],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponsePaginee<ReponseResultat>>(
        `/vehicles/search?${parametres}&page=${pageParam}&limit=${limite}`,
        { publique: true },
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: parametres !== null,
  });
}

/** US-CLI-03. */
export const useFiche = (id: string) =>
  useQuery({
    queryKey: ['fiche', id],
    queryFn: () => api.appeler<ReponseFiche>(`/vehicles/${id}`, { publique: true }),
  });

/** Périodes occupées pendant un mois AAAA-MM. */
export const useOccupations = (vehiculeId: string | undefined, mois: string) =>
  useQuery({
    queryKey: ['occupations', vehiculeId, mois],
    queryFn: () => {
      const debut = versInstant(`${mois}-01`, 0).toISOString();
      const fin = versInstant(`${decalerMois(mois, 1)}-01`, 0).toISOString();
      return api.appeler<ReponsePeriodes>(
        `/vehicles/${vehiculeId}/availability?debut=${debut}&fin=${fin}`,
        { publique: true },
      );
    },
    enabled: vehiculeId !== undefined,
  });

/** Prix calculé par le serveur (10.2). Redemandé à chaque affichage. */
export const useDevis = (vehiculeId: string, periode: Periode | undefined) =>
  useQuery({
    queryKey: ['devis', vehiculeId, periode],
    queryFn: () =>
      api.appeler<ReponseDevis>(`/vehicles/${vehiculeId}/quote`, {
        methode: 'POST',
        corps: periode,
        publique: true,
      }),
    enabled: periode !== undefined,
    staleTime: 0,
  });

/** À la place d'un véhicule qui n'est pas libre aux dates choisies. */
export const useSimilaires = (vehiculeId: string, { debut, fin }: Periode) =>
  useQuery({
    queryKey: ['vehicules', 'similaires', vehiculeId, debut, fin],
    queryFn: () => {
      const dates = new URLSearchParams({ debut, fin }).toString();
      return api.appeler<ReponseResultat[]>(`/vehicles/${vehiculeId}/similar?${dates}`, {
        publique: true,
      });
    },
  });

/** US-CLI-07. Gardées en mémoire jusqu'à la fermeture, pour une consultation sans réseau. */
export const useReservations = (etat: EtatReservation, connecte: boolean) =>
  useInfiniteQuery({
    queryKey: [...CLE_RESERVATIONS, 'liste', etat],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponsePaginee<ReponseResumeReservation>>(
        `/bookings?etat=${etat}&page=${pageParam}`,
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: connecte,
    gcTime: Infinity,
  });

/** Locations d'un mois AAAA-MM, hors annulées et refusées. */
export const useReservationsDuMois = (mois: string) =>
  useQuery({
    queryKey: [...CLE_RESERVATIONS, 'calendrier', mois],
    queryFn: () => {
      const debut = versInstant(`${mois}-01`, 0).toISOString();
      const fin = versInstant(`${decalerMois(mois, 1)}-01`, 0).toISOString();
      return api.appeler<ReponseResumeReservation[]>(
        `/bookings/calendar?debut=${debut}&fin=${fin}`,
      );
    },
    gcTime: Infinity,
  });

export const useReservation = (id: string, connecte: boolean) =>
  useQuery({
    queryKey: [...CLE_RESERVATIONS, 'detail', id],
    queryFn: () => api.appeler<ReponseReservation>(`/bookings/${id}`),
    enabled: connecte,
    gcTime: Infinity,
    // L'autre partie a pu agir depuis : la fiche est relue à chaque ouverture.
    staleTime: 0,
    refetchInterval: ({ state }) =>
      state.data && attendAutrePartie(state.data, new Date())
        ? INTERROGATION_RESERVATION_MS
        : false,
  });

/**
 * Les onglets restent montés : y revenir ne recharge rien. L'accord du loueur doit
 * pourtant s'afficher, donc on actualise ce qui a plus de quelques secondes.
 */
export function useReservationsAJour(): void {
  const requetes = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      void requetes.refetchQueries({ queryKey: CLE_RESERVATIONS, type: 'active', stale: true });
    }, [requetes]),
  );
}

/** Ce qu'une réservation change : les listes, le calendrier et le prix du véhicule. */
const actualiser = (requetes: QueryClient) =>
  Promise.all(
    [CLE_RESERVATIONS, ['vehicules'], ['occupations'], ['devis']].map((queryKey) =>
      requetes.invalidateQueries({ queryKey }),
    ),
  );

/** Corps envoyé en JSON : les dates y sont des textes ISO. */
export type DemandeReservation = Omit<CreationReservation, 'debut' | 'fin'> & Periode;
interface AvecCle<T> {
  corps: T;
  cle: string;
}

/** US-CLI-05. */
export function useReserver() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: ({ corps, cle }: AvecCle<DemandeReservation>) =>
      api.appeler<ReponseReservation>('/bookings', { methode: 'POST', corps, cle }),
    onSuccess: (reservation) =>
      requetes.setQueryData([...CLE_RESERVATIONS, 'detail', reservation.id], reservation),
    // Après un refus aussi : le véhicule vient peut-être d'être pris.
    onSettled: () => void actualiser(requetes),
  });
}

/** Véhicules que le client peut prendre à la place : un autre client peut passer avant lui. */
export const useRemplacement = (reservationId: string) =>
  useQuery({
    queryKey: [...CLE_RESERVATIONS, 'remplacement', reservationId],
    queryFn: () => api.appeler<ReponseRemplacement>(`/bookings/${reservationId}/replacement`),
    staleTime: 0,
  });

/** La réponse est la nouvelle réservation, déjà payée et confirmée. */
export function useChoisirRemplacement(reservationId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: ({ corps, cle }: AvecCle<ChoixRemplacement>) =>
      api.appeler<ReponseReservation>(`/bookings/${reservationId}/replacement`, {
        methode: 'POST',
        corps,
        cle,
      }),
    onSuccess: (nouvelle) =>
      requetes.setQueryData([...CLE_RESERVATIONS, 'detail', nouvelle.id], nouvelle),
    onSettled: () => void actualiser(requetes),
  });
}

export function useRenoncerRemplacement(reservationId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api.appeler<null>(`/bookings/${reservationId}/replacement/refund`, { methode: 'POST' }),
    onSettled: () => actualiser(requetes),
  });
}

/** US-CLI-06. */
export function usePayer() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: ({ corps, cle }: AvecCle<InitiationPaiement>) =>
      api.appeler<ReponsePaiement>('/payments', { methode: 'POST', corps, cle }),
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_RESERVATIONS }),
  });
}

/** Suit un paiement jusqu'à la réponse de l'opérateur. */
export const usePaiement = (id: string) =>
  useQuery({
    queryKey: ['paiement', id],
    queryFn: () => api.appeler<ReponsePaiement>(`/payments/${id}/status`),
    staleTime: 0,
    refetchInterval: ({ state }) =>
      !state.data || enAttenteOperateur(state.data.statut) ? INTERROGATION_PAIEMENT_MS : false,
  });

/** Montant rendu si le client annulait maintenant : il dépend de l'heure. */
export const useDecompte = (reservationId: string) =>
  useQuery({
    queryKey: ['decompte', reservationId],
    queryFn: () => api.appeler<ReponseDecompte>(`/bookings/${reservationId}/cancellation`),
    staleTime: 0,
    gcTime: 0,
  });

export function useAnnuler(reservationId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: { montantRembourseAttendu: number; motif?: string }) =>
      api.appeler<null>(`/bookings/${reservationId}/cancel`, { methode: 'POST', corps }),
    onSettled: () => actualiser(requetes),
  });
}
