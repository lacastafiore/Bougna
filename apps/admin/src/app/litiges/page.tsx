import { Suspense } from 'react';
import { Litiges } from '@/ecrans/Litiges';

/** L'adresse porte le filtre et le dossier ouvert : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Litiges />
    </Suspense>
  );
}
