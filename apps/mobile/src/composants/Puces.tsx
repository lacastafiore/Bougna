import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Texte } from './Texte';

export interface OptionPuce<T> {
  valeur: T;
  libelle: string;
}

/** Choix unique sous forme de pastilles, comme les filtres des maquettes. */
export function Puces<T extends string | number | undefined>({
  titre,
  titreVisible = true,
  options,
  valeur,
  onChange,
  effacable = false,
  defilant = false,
}: {
  titre: string;
  titreVisible?: boolean;
  options: readonly OptionPuce<T>[];
  valeur: T | undefined;
  onChange: (valeur: T | undefined) => void;
  /** Toucher la pastille active la retire. */
  effacable?: boolean;
  /** Une seule ligne qui défile, au lieu de passer à la ligne. */
  defilant?: boolean;
}) {
  const puces = options.map((option) => {
    const active = option.valeur === valeur;
    return (
      <Pressable
        key={String(option.valeur)}
        accessibilityRole="radio"
        accessibilityState={{ checked: active }}
        aria-checked={active}
        onPress={() => onChange(active && effacable ? undefined : option.valeur)}
        style={({ pressed }) => [styles.puce, active && styles.active, pressed && { opacity: 0.7 }]}
      >
        <Texte variante="petit" couleur={active ? 'carte' : 'encre700'}>
          {option.libelle}
        </Texte>
      </Pressable>
    );
  });
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={titre} style={{ gap: espaces.s }}>
      {titreVisible && <Texte variante="etiquette">{titre}</Texte>}
      {defilant ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: espaces.s }}
        >
          {puces}
        </ScrollView>
      ) : (
        <View style={styles.lignes}>{puces}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lignes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s },
  puce: {
    minHeight: CIBLE_TACTILE - 4,
    justifyContent: 'center',
    paddingHorizontal: espaces.l,
    borderRadius: rayons.pastille,
    borderWidth: 1,
    borderColor: couleurs.trait,
    backgroundColor: couleurs.carte,
  },
  active: { backgroundColor: couleurs.encre900, borderColor: couleurs.encre900 },
});
