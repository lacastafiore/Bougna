import type { AjoutAgent, ModificationAgent, ReponseAgent, ReponseParametre } from '@bougna/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { api, clientRequetes } from './index';

export function useParametres() {
  return useQuery({
    queryKey: ['parametres'],
    queryFn: () => api.appeler<ReponseParametre[]>('/admin/settings'),
  });
}

export function useEnregistrerParametre(cle: string) {
  return useMutation({
    mutationFn: (valeur: string) =>
      api.appeler<ReponseParametre>(`/admin/settings/${cle}`, {
        methode: 'PATCH',
        corps: { valeur },
      }),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: ['parametres'] }),
  });
}

export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: () => api.appeler<ReponseAgent[]>('/admin/agents'),
  });
}

/** Téléphone perdu : l'agent est déconnecté, et en associe un autre. */
export function useReinitialiserAgent() {
  return useMutation({
    mutationFn: (id: string) =>
      api.appeler<null>(`/admin/agents/${id}/reset-2fa`, { methode: 'POST' }),
    onSettled: () => clientRequetes.invalidateQueries({ queryKey: ['agents'] }),
  });
}

/** Ajoute un agent, ou change les rôles de celui de l'identifiant donné. */
export function useEnregistrerAgent() {
  return useMutation({
    mutationFn: ({ id, saisie }: { id?: string; saisie: AjoutAgent | ModificationAgent }) =>
      api.appeler<ReponseAgent>(id ? `/admin/agents/${id}` : '/admin/agents', {
        methode: id ? 'PATCH' : 'POST',
        corps: saisie,
      }),
    onSuccess: () => clientRequetes.invalidateQueries({ queryKey: ['agents'] }),
  });
}
