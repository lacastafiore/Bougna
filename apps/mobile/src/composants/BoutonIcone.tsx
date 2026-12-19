import { CIBLE_TACTILE, couleurs } from '@bougna/ui';
import { Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { Icone, type NomIcone } from './Icone';

export function BoutonIcone({
  icone,
  libelle,
  onPress,
  desactive = false,
  style,
}: {
  icone: NomIcone;
  libelle: string;
  onPress: () => void;
  desactive?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={libelle}
      accessibilityState={{ disabled: desactive }}
      disabled={desactive}
      onPress={onPress}
      style={({ pressed }) => [styles.rond, (pressed || desactive) && { opacity: 0.5 }, style]}
    >
      <Icone nom={icone} couleur={couleurs.bleu700} />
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
