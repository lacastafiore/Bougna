import { couleurs, espaces, rayons } from '@bougna/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';

/** Champ qui ouvre une feuille de choix : lieu ou dates. */
export function LigneChoix({
  icone,
  libelle,
  valeur,
  onPress,
}: {
  icone: NomIcone;
  libelle: string;
  valeur: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${libelle} : ${valeur}`}
      onPress={onPress}
      style={({ pressed }) => [styles.ligne, pressed && { backgroundColor: couleurs.bleu50 }]}
    >
      <Icone nom={icone} taille={20} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Texte variante="petit">{libelle}</Texte>
        <Texte variante="fort" numberOfLines={1}>
          {valeur}
        </Texte>
      </View>
      <Icone nom="suite" taille={18} couleur={couleurs.encre300} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    minHeight: 56,
    paddingHorizontal: espaces.m,
    paddingVertical: espaces.s,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.carte,
  },
});
