import { couleurs } from '@bougna/ui';
import { Stack } from 'expo-router';

/** Une conversation ouverte directement garde la liste derrière elle, pour le retour. */
export const unstable_settings = { anchor: 'index' };

export default function MiseEnPageMessages() {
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
