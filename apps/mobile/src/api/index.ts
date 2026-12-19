import { QueryClient } from '@tanstack/react-query';
import { ADRESSE_API, EST_WEB } from '@/outils/config';
import { stockage } from '@/outils/stockage';
import { ClientApi } from './client';
import { ErreurReseau } from './erreurs';
import { envoyer } from './transport';

export const api = new ClientApi({ adresse: ADRESSE_API, web: EST_WEB, stockage, envoyer });

export const clientRequetes = new QueryClient({
  defaultOptions: {
    // « always » : sans réseau, l'appel échoue et l'écran l'affiche, au lieu
    // de rester en attente sans rien dire.
    queries: {
      networkMode: 'always',
      // Désactivé par défaut avec « always ».
      refetchOnReconnect: true,
      staleTime: 30_000,
      retry: (echecs, erreur) => erreur instanceof ErreurReseau && echecs < 2,
    },
    mutations: { networkMode: 'always', retry: false },
  },
});
