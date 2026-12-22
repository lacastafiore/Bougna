import { CIBLE_TACTILE, couleurs, rayons } from '@bougna/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import type { OptionPuce } from './Puces';
import { Texte } from './Texte';

/** Deux façons d'afficher le même contenu, côte à côte. */
export function Bascule<T extends string>({
  titre,
  options,
  valeur,
  onChange,
}: {
  titre: string;
  options: readonly OptionPuce<T>[];
  valeur: T;
  onChange: (valeur: T) => void;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={titre} style={styles.cadre}>
      {options.map((option) => {
        const active = option.valeur === valeur;
        return (
          <Pressable
            key={option.valeur}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            aria-checked={active}
            onPress={() => onChange(option.valeur)}
            style={({ pressed }) => [
              styles.choix,
              active && styles.actif,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Texte variante={active ? 'fort' : 'corps'}>{option.libelle}</Texte>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 360,
    padding: 3,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.trait,
  },
  choix: {
    flex: 1,
    minHeight: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: rayons.champ - 3,
  },
  actif: { backgroundColor: couleurs.carte },
});
