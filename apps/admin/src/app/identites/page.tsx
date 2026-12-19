import { Suspense } from 'react';
import { Identites } from '@/ecrans/Identites';

/** L'adresse porte le filtre et le dossier ouvert : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Identites />
    </Suspense>
  );
}
