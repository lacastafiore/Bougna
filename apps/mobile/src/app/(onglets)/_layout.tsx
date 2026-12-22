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
          // Une fiche ouverte depuis l'accueil revient à l'accueil.
          backBehavior="history"
          screenOptions={{
            headerShown: false,
            title: 'Bougna',
            sceneStyle: { backgroundColor: couleurs.papier },
          }}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="recherche" />
          <Tabs.Screen name="reservations" />
          <Tabs.Screen name="annonces" />
          <Tabs.Screen name="calendrier" />
          <Tabs.Screen name="revenus" />
          <Tabs.Screen name="notifications" />
          <Tabs.Screen name="profil" />
        </Tabs>
      </View>
    </View>
  );
}
