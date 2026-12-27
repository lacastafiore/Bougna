import { Suspense } from 'react';
import { Signalements } from '@/ecrans/Signalements';

/** L'adresse porte le filtre et le dossier ouvert : Next exige Suspense pour la lire. */
export default function Page() {
  return (
    <Suspense>
      <Signalements />
    </Suspense>
  );
}
