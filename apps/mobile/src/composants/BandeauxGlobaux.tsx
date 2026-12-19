import NetInfo from '@react-native-community/netinfo';
import { couleurs, espaces, OMBRE, rayons } from '@bougna/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAnnonce } from '@/outils/memoire';
import { Texte } from './Texte';

/** Le message reste au-dessus de la barre de navigation, sans cacher le titre. */
const HAUTEUR_BARRE = 56;

/** Hors connexion, et confirmations qui disparaissent seules. */
export function BandeauxGlobaux() {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const { texte, succes } = useAnnonce();
  const [horsLigne, setHorsLigne] = useState(false);

  useEffect(
    () => NetInfo.addEventListener(({ isConnected }) => setHorsLigne(isConnected === false)),
    [],
  );
  useEffect(() => {
    if (!texte) return;
    const minuterie = setTimeout(() => useAnnonce.setState({ texte: null }), 6_000);
    return () => clearTimeout(minuterie);
  }, [texte]);

  const message = horsLigne ? t('commun.horsLigne') : texte;
  if (!message) return null;
  return (
    <View style={[styles.zone, { bottom: bottom + HAUTEUR_BARRE + espaces.m }]}>
      <View
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={[styles.bulle, !horsLigne && succes && { backgroundColor: couleurs.vert700 }]}
      >
        <Texte variante="fort" couleur="carte" style={{ textAlign: 'center' }}>
          {message}
        </Texte>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    position: 'absolute',
    left: espaces.l,
    right: espaces.l,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  bulle: {
    maxWidth: 480,
    paddingHorizontal: espaces.l,
    paddingVertical: espaces.m,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.encre900,
    boxShadow: OMBRE,
  },
});
