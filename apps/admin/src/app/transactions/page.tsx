import { Suspense } from 'react';
import { Transactions } from '@/ecrans/Transactions';

/** L'adresse porte le filtre et la page : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Transactions />
    </Suspense>
  );
}
