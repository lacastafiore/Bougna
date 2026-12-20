import { Suspense } from 'react';
import { Versements } from '@/ecrans/Versements';

/** L'adresse porte le filtre et la page : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Versements />
    </Suspense>
  );
}
