import { couleurs } from '@bougna/ui';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { Navigation } from '@/composants/Navigation';
import { useFormat } from '@/outils/ecran';

export default function MiseEnPageOnglets() {
  const mobile = useFormat() === 'mobile';
  return (
    <View style={{ flex: 1, flexDirection: mobile ? 'column-reverse' : 'row' }}>
      <Navigation />
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={() => null}
          screenOptions={{
            headerShown: false,
            title: 'Bougna',
            sceneStyle: { backgroundColor: couleurs.papier },
          }}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="annonces" />
          <Tabs.Screen name="profil" />
        </Tabs>
      </View>
    </View>
  );
}
