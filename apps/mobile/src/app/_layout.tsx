import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { couleurs } from '@bougna/ui';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: couleurs.papier },
        }}
      />
    </>
  );
}
