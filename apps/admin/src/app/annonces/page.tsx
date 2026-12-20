import { Suspense } from 'react';
import { Moderation } from '@/ecrans/Moderation';

/** L'adresse porte le filtre et le dossier ouvert : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Moderation />
    </Suspense>
  );
}
