import { QueryClient } from '@tanstack/react-query';
import { ClientApi, ErreurReseau } from './client';

export const api = new ClientApi(process.env.NEXT_PUBLIC_API_URL ?? '');

export const clientRequetes = new QueryClient({
  defaultOptions: {
    // « always » : sans réseau, l'appel échoue et l'écran l'affiche, au lieu
    // de rester en attente sans rien dire.
    queries: {
      networkMode: 'always',
      refetchOnReconnect: true,
      staleTime: 15_000,
      retry: (echecs, erreur) => erreur instanceof ErreurReseau && echecs < 2,
    },
    mutations: { networkMode: 'always', retry: false },
  },
});
