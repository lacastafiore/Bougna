import { couleurs } from '@bougna/ui';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useSession } from '@/api/session';
import { Navigation } from '@/composants/Navigation';
import { SuiviPush } from '@/ecrans/SuiviPush';
import { useFormat } from '@/outils/ecran';

export default function MiseEnPageOnglets() {
  const mobile = useFormat() === 'mobile';
  const connecte = useSession((s) => s.statut === 'connecte');
  return (
    <View style={{ flex: 1, flexDirection: mobile ? 'column-reverse' : 'row' }}>
      <Navigation />
      {connecte && <SuiviPush />}
      <View style={{ flex: 1 }}>
        <Tabs
          tabBar={() => null}
          // Une fiche ouverte depuis la recherche revient à la recherche.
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
          <Tabs.Screen name="statistiques" />
          <Tabs.Screen name="revenus" />
          <Tabs.Screen name="messages" />
          <Tabs.Screen name="notifications" />
          <Tabs.Screen name="profil" />
        </Tabs>
      </View>
    </View>
  );
}
