import type {
  AjoutRole,
  ChangementEmail,
  ConfirmationEmail,
  ModificationProfil,
  PreferencesNotification,
  ReponseConfig,
  ReponseDocument,
  ReponseMoi,
  TypeDocument,
} from '@bougna/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ajouterFichier, type FichierChoisi } from '@/outils/fichiers';
import { api } from './index';
import { CLE_MOI, useSession } from './session';

const CLE_DOCUMENTS = ['documents'];

export const useConfig = () =>
  useQuery({
    queryKey: ['config'],
    queryFn: () => api.appeler<ReponseConfig>('/config', { publique: true }),
    staleTime: 10 * 60_000,
  });

export function useMoi() {
  const connecte = useSession((s) => s.statut === 'connecte');
  return useQuery({
    queryKey: CLE_MOI,
    queryFn: () => api.appeler<ReponseMoi>('/me'),
    enabled: connecte,
  });
}

export const useDocuments = () =>
  useQuery({
    queryKey: CLE_DOCUMENTS,
    queryFn: () => api.appeler<ReponseDocument[]>('/me/documents'),
  });

export function useModifierProfil() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: ModificationProfil) =>
      api.appeler<ReponseMoi>('/me', { methode: 'PATCH', corps }),
    onSuccess: (moi) => requetes.setQueryData(CLE_MOI, moi),
  });
}

export function useChoisirNotifications() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: PreferencesNotification) =>
      api.appeler<ReponseMoi>('/me/notification-preferences', { methode: 'PATCH', corps }),
    onSuccess: (moi) => requetes.setQueryData(CLE_MOI, moi),
  });
}

/** Envoie un code à la nouvelle adresse. */
export const demanderEmail = (corps: ChangementEmail) =>
  api.appeler('/me/email', { methode: 'POST', corps });

export function useConfirmerEmail() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: ConfirmationEmail) =>
      api.appeler<ReponseMoi>('/me/email/verify', { methode: 'POST', corps }),
    onSuccess: (moi) => requetes.setQueryData(CLE_MOI, moi),
  });
}

export function useAjouterRole() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (corps: AjoutRole) =>
      api.appeler<ReponseMoi>('/me/roles', { methode: 'POST', corps }),
    onSuccess: (moi) => requetes.setQueryData(CLE_MOI, moi),
  });
}

export function useDeposerDocument() {
  const requetes = useQueryClient();
  return useMutation({
    mutationFn: (depot: {
      type: TypeDocument;
      fichier: FichierChoisi;
      dateExpiration?: string;
    }) => {
      const corps = new FormData();
      // Les champs avant le fichier : l'API les lit dans l'ordre.
      corps.append('type', depot.type);
      if (depot.dateExpiration) corps.append('dateExpiration', depot.dateExpiration);
      ajouterFichier(corps, 'fichier', depot.fichier);
      return api.appeler<ReponseDocument>('/me/documents', { methode: 'POST', corps });
    },
    // Le dépôt change aussi le statut du dossier et la photo du permis.
    onSuccess: () =>
      Promise.all([
        requetes.invalidateQueries({ queryKey: CLE_DOCUMENTS }),
        requetes.invalidateQueries({ queryKey: CLE_MOI }),
      ]),
  });
}
