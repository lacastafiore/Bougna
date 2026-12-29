import type {
  Blocage,
  CreationVehicule,
  EtatDesLieuxSaisi,
  EtatReservation,
  ModificationVehicule,
  MoyenEncaissementSaisi,
  ReponseAnnonce,
  ReponseCalendrier,
  ReponseDocument,
  ReponseMoyenEncaissement,
  ReponsePaginee,
  ReponsePhoto,
  ReponseReservation,
  ReponseResultat,
  ReponseResumeAnnonce,
  ReponseResumeReservation,
  ReponseRevenus,
  ReponseTableauDeBord,
  ReponseVersement,
} from '@bougna/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import type { TypeDocumentVehicule } from '@/outils/annonce';
import { decalerMois, versInstant } from '@/outils/dates';
import { ajouterFichier, type FichierChoisi } from '@/outils/fichiers';
import type { FichierExporte } from '@/outils/partage.types';
import { api } from './index';
import { CLE_RESERVATIONS, pageSuivante } from './location';
import { CLE_MOI } from './session';

const CLE_ANNONCES = ['annonces'];
const CLE_CALENDRIER = ['calendrier'];
const CLE_REVENUS = ['revenus'];
const CLE_A_TRAITER = [...CLE_RESERVATIONS, 'recues', 'nombre'];
/** Une demande attend une réponse : le compteur se met à jour sans ouvrir l'onglet. */
const INTERROGATION_DEMANDES_MS = 60_000;

/** Les onglets restent montés : on actualise au retour ce qui a pu changer ailleurs. */
export function useLoueurAJour(): void {
  const requetes = useQueryClient();
  useFocusEffect(
    useCallback(() => {
      // Le compte aussi : un agent a pu valider ou suspendre le loueur.
      for (const queryKey of [CLE_ANNONCES, CLE_CALENDRIER, CLE_REVENUS, CLE_MOI]) {
        void requetes.refetchQueries({ queryKey, type: 'active', stale: true });
      }
    }, [requetes]),
  );
}

/** US-LOU-02. */
export const useAnnonces = (connecte: boolean, limite = 20) =>
  useInfiniteQuery({
    queryKey: [...CLE_ANNONCES, 'liste', limite],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponsePaginee<ReponseResumeAnnonce>>(
        `/owner/vehicles?page=${pageParam}&limit=${limite}`,
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: connecte,
  });

export const useAnnonce = (id: string, connecte: boolean) =>
  useQuery({
    queryKey: [...CLE_ANNONCES, 'detail', id],
    queryFn: () => api.appeler<ReponseAnnonce>(`/owner/vehicles/${id}`),
    enabled: connecte,
  });

/** Corps en JSON : création sans identifiant, modification sinon. */
export function useEnregistrerAnnonce(id?: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: CreationVehicule | ModificationVehicule) =>
      api.appeler<ReponseAnnonce>(id ? `/owner/vehicles/${id}` : '/owner/vehicles', {
        methode: id ? 'PATCH' : 'POST',
        corps,
      }),
    onSuccess: (annonce) => {
      requetes.setQueryData([...CLE_ANNONCES, 'detail', annonce.id], annonce);
      return requetes.invalidateQueries({ queryKey: CLE_ANNONCES });
    },
  });
}

/** Envoi en modération, pause, reprise et archivage. */
export function useAgirAnnonce(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (action: 'submit' | 'pause' | 'resume' | 'archiver') =>
      action === 'archiver'
        ? api.appeler<null>(`/owner/vehicles/${id}`, { methode: 'DELETE' })
        : api.appeler<unknown>(`/owner/vehicles/${id}/${action}`, { methode: 'POST' }),
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_ANNONCES }),
  });
}

/** Une photo à la fois : un réseau lent ne fait pas échouer les autres. */
export function useAjouterPhotos(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: async (photos: FichierChoisi[]) => {
      for (const photo of photos) {
        const corps = new FormData();
        ajouterFichier(corps, 'fichier', photo);
        await api.appeler<ReponsePhoto[]>(`/owner/vehicles/${id}/photos`, {
          methode: 'POST',
          corps,
        });
        // Chaque photo reçue s'affiche, même si la suivante échoue.
        void requetes.invalidateQueries({ queryKey: [...CLE_ANNONCES, 'detail', id] });
      }
    },
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_ANNONCES }),
  });
}

/** Change l'ordre des photos, ou en supprime une. */
export function useRangerPhotos(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (demande: { photoIds: string[] } | { supprimer: string }) =>
      'supprimer' in demande
        ? api.appeler<unknown>(`/owner/vehicles/${id}/photos/${demande.supprimer}`, {
            methode: 'DELETE',
          })
        : api.appeler<unknown>(`/owner/vehicles/${id}/photos`, {
            methode: 'PATCH',
            corps: demande,
          }),
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_ANNONCES }),
  });
}

export function useDeposerDocumentVehicule(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (depot: {
      type: TypeDocumentVehicule;
      fichier: FichierChoisi;
      dateExpiration?: string;
    }) => {
      const corps = new FormData();
      // Les champs avant le fichier : l'API les lit dans l'ordre.
      corps.append('type', depot.type);
      if (depot.dateExpiration) corps.append('dateExpiration', depot.dateExpiration);
      ajouterFichier(corps, 'fichier', depot.fichier);
      return api.appeler<ReponseDocument>(`/owner/vehicles/${id}/documents`, {
        methode: 'POST',
        corps,
      });
    },
    onSuccess: () => requetes.invalidateQueries({ queryKey: CLE_ANNONCES }),
  });
}

/** US-LOU-03 : un mois AAAA-MM. */
export const useCalendrier = (vehiculeId: string | undefined, mois: string) =>
  useQuery({
    queryKey: [...CLE_CALENDRIER, vehiculeId, mois],
    queryFn: () => {
      const debut = versInstant(`${mois}-01`, 0).toISOString();
      const fin = versInstant(`${decalerMois(mois, 1)}-01`, 0).toISOString();
      return api.appeler<ReponseCalendrier>(
        `/owner/vehicles/${vehiculeId}/calendar?debut=${debut}&fin=${fin}`,
      );
    },
    enabled: vehiculeId !== undefined,
  });

export function useBloquer(vehiculeId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: { debut: string; fin: string; motif: Blocage['motif'] }) =>
      api.appeler<unknown>(`/owner/vehicles/${vehiculeId}/blocks`, { methode: 'POST', corps }),
    // Après un refus aussi : une réservation vient peut-être d'arriver.
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_CALENDRIER }),
  });
}

export function useDebloquer(vehiculeId: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (blocageId: string) =>
      api.appeler<null>(`/owner/vehicles/${vehiculeId}/blocks/${blocageId}`, {
        methode: 'DELETE',
      }),
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_CALENDRIER }),
  });
}

/** Autres véhicules du loueur, libres aux dates d'une réservation qu'il ne peut pas honorer. */
export const useProposables = (reservationId: string) =>
  useQuery({
    queryKey: [...CLE_RESERVATIONS, 'proposables', reservationId],
    queryFn: () => api.appeler<ReponseResultat[]>(`/owner/bookings/${reservationId}/alternatives`),
    staleTime: 0,
  });

/** US-LOU-04. */
export const useReservationsRecues = (etat: EtatReservation, connecte: boolean) =>
  useInfiniteQuery({
    queryKey: [...CLE_RESERVATIONS, 'recues', etat],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponsePaginee<ReponseResumeReservation>>(
        `/owner/bookings?etat=${etat}&page=${pageParam}`,
      ),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: connecte,
    gcTime: Infinity,
  });

export const useNombreDemandes = (actif: boolean) =>
  useQuery({
    queryKey: CLE_A_TRAITER,
    queryFn: () =>
      api.appeler<ReponsePaginee<unknown>>('/owner/bookings?etat=a_traiter&page=1&limit=1'),
    select: ({ meta }) => meta.total,
    enabled: actif,
    refetchInterval: INTERROGATION_DEMANDES_MS,
  }).data ?? 0;

type ActionReservation =
  | { action: 'accept' }
  | { action: 'refuse' | 'cancel'; motif: string; vehiculeProposeId?: string }
  | { action: 'checkout'; etat: EtatDesLieuxSaisi };

/** Réponse à une demande, annulation et retour (US-LOU-04 et 05). Le départ est dans etat.ts. */
export function useAgirReservation(id: string) {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (demande: ActionReservation): Promise<ReponseReservation | null> => {
      switch (demande.action) {
        case 'accept':
          return api.appeler(`/owner/bookings/${id}/accept`, { methode: 'POST' });
        case 'refuse':
        case 'cancel':
          return api.appeler(`/owner/bookings/${id}/${demande.action}`, {
            methode: 'POST',
            corps: { motif: demande.motif, vehiculeProposeId: demande.vehiculeProposeId },
          });
        default:
          return api.appeler(`/bookings/${id}/${demande.action}`, {
            methode: 'POST',
            corps: demande.etat,
          });
      }
    },
    // Trop d'annulations suspendent le compte.
    onSettled: () =>
      Promise.all(
        [CLE_RESERVATIONS, CLE_CALENDRIER, CLE_REVENUS, CLE_MOI].map((queryKey) =>
          requetes.invalidateQueries({ queryKey }),
        ),
      ),
  });
}

/** US-LOU-06. */
export const useRevenus = (connecte: boolean) =>
  useQuery({
    queryKey: [...CLE_REVENUS, 'resume'],
    queryFn: () => api.appeler<ReponseRevenus>('/owner/earnings'),
    enabled: connecte,
  });

export const useVersements = (connecte: boolean) =>
  useInfiniteQuery({
    queryKey: [...CLE_REVENUS, 'versements'],
    queryFn: ({ pageParam }) =>
      api.appeler<ReponsePaginee<ReponseVersement>>(`/owner/payouts?page=${pageParam}`),
    initialPageParam: 1,
    getNextPageParam: pageSuivante,
    enabled: connecte,
  });

export const useMoyens = (connecte: boolean) =>
  useQuery({
    queryKey: [...CLE_REVENUS, 'moyens'],
    queryFn: () => api.appeler<ReponseMoyenEncaissement[]>('/owner/payout-methods'),
    enabled: connecte,
  });

export function useGererMoyens() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (
      demande: { ajouter: MoyenEncaissementSaisi } | { parDefaut: string } | { supprimer: string },
    ): Promise<unknown> => {
      if ('ajouter' in demande) {
        return api.appeler('/owner/payout-methods', { methode: 'POST', corps: demande.ajouter });
      }
      return 'parDefaut' in demande
        ? api.appeler(`/owner/payout-methods/${demande.parDefaut}/default`, { methode: 'POST' })
        : api.appeler(`/owner/payout-methods/${demande.supprimer}`, { methode: 'DELETE' });
    },
    onSettled: () => requetes.invalidateQueries({ queryKey: CLE_REVENUS }),
  });
}

/** LOU-01. */
export const useTableauDeBord = (connecte: boolean, mois: string) =>
  useQuery({
    queryKey: [...CLE_REVENUS, 'tableau', mois],
    queryFn: () => api.appeler<ReponseTableauDeBord>(`/owner/dashboard?mois=${mois}`),
    enabled: connecte,
  });

export const lireReleveMensuel = async (mois: string): Promise<FichierExporte> => ({
  nom: `releve-bougna-${mois}.pdf`,
  type: 'application/pdf',
  contenu: await api.appeler<Uint8Array<ArrayBuffer>>(`/owner/statements/${mois}.pdf`, {
    fichier: true,
  }),
});

/** Le navigateur retire la marque UTF-8 en lisant la réponse ; Excel en a besoin. */
export const lireVersements = async (): Promise<FichierExporte> => {
  const texte = await api.appeler<string>('/owner/payouts/export');
  const contenu = texte.startsWith('\ufeff') ? texte : `\ufeff${texte}`;
  return { nom: 'versements-bougna.csv', type: 'text/csv', contenu };
};
