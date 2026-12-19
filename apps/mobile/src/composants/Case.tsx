import { CIBLE_TACTILE, couleurs, espaces } from '@bougna/ui';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icone } from './Icone';
import { Texte } from './Texte';

export function Case({
  libelle,
  cochee,
  onChange,
  erreur,
}: {
  libelle: string;
  cochee: boolean;
  onChange: (cochee: boolean) => void;
  erreur?: string;
}) {
  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: cochee }}
        aria-checked={cochee}
        accessibilityLabel={erreur ? `${libelle}. ${erreur}` : libelle}
        onPress={() => onChange(!cochee)}
        style={styles.ligne}
      >
        <View
          style={[
            styles.case,
            cochee && styles.cochee,
            erreur !== undefined && { borderColor: couleurs.rouge500 },
          ]}
        >
          {cochee && <Icone nom="coche" taille={16} couleur={couleurs.carte} />}
        </View>
        <Texte style={{ flex: 1 }}>{libelle}</Texte>
      </Pressable>
      {erreur !== undefined && (
        <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
          {erreur}
        </Texte>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { minHeight: CIBLE_TACTILE, flexDirection: 'row', alignItems: 'center', gap: espaces.m },
  case: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: couleurs.encre300,
    backgroundColor: couleurs.carte,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cochee: { backgroundColor: couleurs.bleu600, borderColor: couleurs.bleu600 },
});
