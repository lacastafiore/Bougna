import { couleurs } from '@bougna/ui';
import { Redirect, Stack } from 'expo-router';
import { useSession } from '@/api/session';

/** Une sous-page ouverte directement garde la liste derrière elle, pour le retour. */
export const unstable_settings = { anchor: 'index' };

/** LOU-02 : réservé à l'espace loueur, ce que l'API vérifie aussi. */
export default function MiseEnPageAnnonces() {
  const espace = useSession((s) => s.espace);
  if (espace !== 'loueur') return <Redirect href="/" />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        title: 'Bougna',
        contentStyle: { backgroundColor: couleurs.papier },
      }}
    />
  );
}
