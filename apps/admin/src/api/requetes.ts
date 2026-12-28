import type {
  CreationMarque,
  ModificationMarque,
  ReponseAnnonceModeration,
  ReponseAvisAdmin,
  ReponseDetailKyc,
  ReponseDetailModeration,
  ReponseDossierKyc,
  ReponseMarque,
  ReponsePaginee,
  ReponseReferentiels,
} from '@bougna/shared';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useCleIdempotence } from '@/outils/idempotence';
import { estPerimee } from './client';
import { api, clientRequetes } from './index';

/** Les files à traiter, rangées par domaine de l'API. */
export type Domaine = 'kyc' | 'vehicles' | 'reviews';
interface Listes {
  kyc: ReponseDossierKyc;
  vehicles: ReponseAnnonceModeration;
  reviews: ReponseAvisAdmin;
}
interface Details {
  kyc: ReponseDetailKyc;
  vehicles: ReponseDetailModeration;
  reviews: ReponseAvisAdmin;
}

const PAR_PAGE = 20;
const ACTUALISATION_MS = 60_000;

export function useListe<D extends Domaine>(domaine: D, statut: string, page: number) {
  return useQuery({
    queryKey: [domaine, 'liste', statut, page],
    queryFn: () =>
      api.appeler<ReponsePaginee<Listes[D]>>(
        `/admin/${domaine}?${new URLSearchParams({ statut, page: String(page), limit: String(PAR_PAGE) })}`,
      ),
    // Change de page sans vider la liste, mais jamais d'un statut à l'autre.
    placeholderData: (avant, requete) =>
      requete?.queryKey[2] === statut ? keepPreviousData(avant) : undefined,
  });
}

/** Domaines dont la liste montre d'abord ce qui attend une décision. */
export type DomaineAttente = Domaine | 'disputes' | 'reports';

/** Les réservations sont toutes dans une liste : seules les absences à décider comptent. */
const ATTENTE_RESERVATIONS = '?absence=A_DECIDER&limit=1';

/** Nombre de dossiers à traiter, affiché dans le menu. */
export function useNombreEnAttente(domaine?: DomaineAttente | 'bookings') {
  const { data } = useQuery({
    queryKey: [domaine, 'attente'],
    queryFn: () =>
      api.appeler<ReponsePaginee<unknown>>(
        `/admin/${domaine}${domaine === 'bookings' ? ATTENTE_RESERVATIONS : '?limit=1'}`,
      ),
    enabled: domaine !== undefined,
    select: ({ meta }) => meta.total,
    refetchInterval: ACTUALISATION_MS,
  });
  return data;
}

/**
 * Chaque lecture est journalisée par l'API et donne des liens valables quelques
 * minutes : le dossier n'est ni gardé en mémoire, ni relu sans raison.
 */
export function useDetail<D extends Domaine>(domaine: D, id: string) {
  return useQuery({
    queryKey: [domaine, 'detail', id],
    queryFn: () => api.appeler<Details[D]>(`/admin/${domaine}/${id}`),
    gcTime: 0,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useReferentiels() {
  return useQuery({
    queryKey: ['referentiels'],
    queryFn: () => api.appeler<ReponseReferentiels>('/references', { publique: true }),
    staleTime: Infinity,
  });
}

export function useMarques() {
  return useQuery({
    queryKey: ['marques'],
    queryFn: () => api.appeler<ReponseMarque[]>('/admin/brands'),
  });
}

/** Ajoute une marque, ou modifie celle de l'identifiant donné. */
export function useEnregistrerMarque() {
  return useMutation({
    mutationFn: ({ id, saisie }: { id?: string; saisie: CreationMarque | ModificationMarque }) =>
      api.appeler<ReponseMarque>(id ? `/admin/brands/${id}` : '/admin/brands', {
        methode: id ? 'PATCH' : 'POST',
        corps: saisie,
      }),
    // Renommer change aussi les annonces affichées ailleurs.
    onSuccess: () =>
      clientRequetes.invalidateQueries({
        predicate: ({ queryKey }) => queryKey[0] === 'marques' || queryKey[0] === 'vehicles',
      }),
  });
}

export interface Decision {
  /** Suite de l'adresse, par exemple « approve » ou « documents/…/reject ». */
  action: string;
  corps?: object;
}

export type DomaineDecision = DomaineAttente | 'bookings' | 'payouts' | 'refunds';

/** Écrans à relire ensemble : l'identité du loueur est aussi affichée sur ses annonces. */
const MODERATION: readonly unknown[] = ['kyc', 'vehicles'];
const FINANCE: readonly unknown[] = ['bookings', 'payouts', 'refunds'];
/** Le dossier d'une réservation montre aussi ses litiges. */
const LITIGES: readonly unknown[] = ['disputes', 'bookings'];

function familleDe(domaine: DomaineDecision): readonly unknown[] {
  if (FINANCE.includes(domaine)) return FINANCE;
  if (domaine === 'disputes') return LITIGES;
  return domaine === 'reviews' || domaine === 'reports' ? [domaine] : MODERATION;
}

/**
 * Décision sur un dossier. Un conflit (409) veut dire qu'il a changé pendant
 * l'examen : il est relu aussi, pour montrer son état actuel. Renvoyée après une
 * coupure, la même décision garde sa clé : elle n'a qu'un seul effet.
 */
export function useDecision(domaine: DomaineDecision, id?: string) {
  const cle = useCleIdempotence();
  const finance = FINANCE.includes(domaine);
  return useMutation({
    mutationFn: (decision: Decision) => {
      const { action, corps } = decision;
      const chemin = ['/admin', domaine, id, action].filter(Boolean).join('/');
      return api.appeler<unknown>(chemin, {
        methode: 'POST',
        corps,
        cleIdempotence: finance ? cle(decision) : undefined,
      });
    },
    onSettled: (_, erreur) => {
      // Sans réponse, un versement a pu partir : la liste est relue dans tous les cas.
      if (erreur && !estPerimee(erreur) && !finance) return;
      const famille = familleDe(domaine);
      return clientRequetes.invalidateQueries({
        predicate: ({ queryKey }) => famille.includes(queryKey[0]),
      });
    },
  });
}
