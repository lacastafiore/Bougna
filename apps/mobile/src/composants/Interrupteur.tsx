import { CIBLE_TACTILE, couleurs, espaces } from '@bougna/ui';
import { StyleSheet, Switch, View } from 'react-native';
import { Texte } from './Texte';

/** Réglage qui s'applique aussitôt, sans bouton d'enregistrement. */
export function Interrupteur({
  libelle,
  aide,
  actif,
  onChange,
  desactive = false,
}: {
  libelle: string;
  aide?: string;
  actif: boolean;
  onChange: (actif: boolean) => void;
  desactive?: boolean;
}) {
  return (
    <View style={styles.ligne}>
      <View style={{ flex: 1 }}>
        <Texte variante="fort">{libelle}</Texte>
        {aide !== undefined && <Texte variante="petit">{aide}</Texte>}
      </View>
      <Switch
        accessibilityLabel={aide ? `${libelle}. ${aide}` : libelle}
        value={actif}
        onValueChange={onChange}
        disabled={desactive}
        trackColor={{ false: couleurs.encre300, true: couleurs.bleu600 }}
        thumbColor={couleurs.carte}
        ios_backgroundColor={couleurs.encre300}
        // Sur le web, la couleur du bouton allumé se règle à part.
        {...{ activeThumbColor: couleurs.carte }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: {
    minHeight: CIBLE_TACTILE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.l,
    paddingHorizontal: espaces.l,
    paddingVertical: espaces.m,
  },
});
