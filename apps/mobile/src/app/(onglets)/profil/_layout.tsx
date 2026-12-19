import { couleurs, espaces } from '@bougna/ui';
import { Redirect, Stack, usePathname } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSession } from '@/api/session';
import { ListeProfil } from '@/ecrans/ListeProfil';
import { useFormat } from '@/outils/ecran';

/** Une sous-page ouverte directement garde le profil derrière elle, pour le retour. */
export const unstable_settings = { anchor: 'index' };

/** Sur grand écran, la liste des réglages reste à gauche de la page ouverte. */
export default function MiseEnPageProfil() {
  const connecte = useSession((s) => s.statut === 'connecte');
  const racine = usePathname() === '/profil';
  const large = useFormat() !== 'mobile' && connecte;
  return (
    <View style={styles.page}>
      {large && (
        <ScrollView style={styles.liste} contentContainerStyle={{ padding: espaces.xl }}>
          <ListeProfil />
        </ScrollView>
      )}
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            title: 'Bougna',
            animation: large ? 'none' : 'default',
            contentStyle: { backgroundColor: couleurs.papier },
          }}
        />
      </View>
      {!connecte && !racine && <Redirect href="/profil" />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row', backgroundColor: couleurs.papier },
  liste: {
    width: 340,
    flexGrow: 0,
    flexShrink: 0,
    borderRightWidth: 1,
    borderRightColor: couleurs.trait,
  },
});
