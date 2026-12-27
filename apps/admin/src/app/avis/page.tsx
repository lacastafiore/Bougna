import { Suspense } from 'react';
import { Avis } from '@/ecrans/Avis';

/** L'adresse porte le filtre et le dossier ouvert : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Avis />
    </Suspense>
  );
}
