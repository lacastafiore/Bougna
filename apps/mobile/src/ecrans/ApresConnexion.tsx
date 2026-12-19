import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useRetour } from '@/outils/memoire';

/** Connecté : revient à la page qui attendait, sans l'ajouter une seconde fois à l'historique. */
export function ApresConnexion() {
  const router = useRouter();
  const page = useRetour((s) => s.page);
  useEffect(() => router.dismissTo(page), [router, page]);
  return null;
}
