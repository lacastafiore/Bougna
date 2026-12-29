import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Texte } from './Texte';

const LIGNES = 2;

/** Deux lignes, puis « Voir plus » seulement si le texte est plus long. */
export function TexteRepliable({ children }: { children: string }) {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const [replie, setReplie] = useState(0);
  const [entier, setEntier] = useState(0);
  return (
    <View style={{ overflow: 'hidden' }}>
      <Texte
        couleur="encre900"
        numberOfLines={ouvert ? undefined : LIGNES}
        onLayout={({ nativeEvent }) => {
          if (!ouvert) setReplie(nativeEvent.layout.height);
        }}
      >
        {children}
      </Texte>
      {/* Copie invisible : le nombre de lignes n'est pas connu sur le web. */}
      <Texte
        aria-hidden
        style={styles.mesure}
        onLayout={({ nativeEvent }) => setEntier(nativeEvent.layout.height)}
      >
        {children}
      </Texte>
      {replie > 0 && entier > replie + 1 && (
        <Pressable
          accessibilityRole="button"
          aria-expanded={ouvert}
          hitSlop={12}
          onPress={() => setOuvert(!ouvert)}
          style={styles.bouton}
        >
          <Texte variante="fort" couleur="bleu700">
            {t(ouvert ? 'commun.voirMoins' : 'commun.voirPlus')}
          </Texte>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mesure: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, pointerEvents: 'none' },
  bouton: { alignSelf: 'flex-start', paddingTop: 4 },
});
