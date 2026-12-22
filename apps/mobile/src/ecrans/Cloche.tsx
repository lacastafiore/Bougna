import { CIBLE_TACTILE, couleurs } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useNonLues } from '@/api/notifications';
import { useSession } from '@/api/session';
import { Compteur } from '@/composants/Compteur';
import { Icone } from '@/composants/Icone';

/** Sur mobile, en haut de l'accueil ; ailleurs, le menu a sa propre entrée. */
export function Cloche() {
  const { t } = useTranslation();
  const router = useRouter();
  const connecte = useSession((s) => s.statut === 'connecte');
  const nombre = useNonLues();
  if (!connecte) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        nombre > 0
          ? `${t('notifications.titre')}, ${t('notifications.nonLues', { count: nombre })}`
          : t('notifications.titre')
      }
      onPress={() => router.navigate('/notifications')}
      style={({ pressed }) => [styles.rond, pressed && { opacity: 0.5 }]}
    >
      <View>
        <Icone nom="cloche" couleur={couleurs.bleu700} />
        <Compteur nombre={nombre} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rond: {
    width: CIBLE_TACTILE,
    height: CIBLE_TACTILE,
    borderRadius: CIBLE_TACTILE / 2,
    backgroundColor: couleurs.bleu50,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
