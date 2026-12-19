import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { type ComponentRef, type Ref, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import { formaterSaisieDate } from '@/outils/dates';
import { Icone } from './Icone';
import { familles, Texte } from './Texte';

export interface ChampProps extends TextInputProps {
  libelle: string;
  aide?: string;
  erreur?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function Champ({
  libelle,
  aide,
  erreur,
  secureTextEntry,
  editable = true,
  style,
  ...autres
}: ChampProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const [actif, setActif] = useState(false);
  const message = erreur ?? aide;
  return (
    <View style={styles.groupe}>
      <Texte variante="etiquette">{libelle}</Texte>
      <View
        style={[
          styles.cadre,
          actif && styles.actif,
          erreur !== undefined && styles.enErreur,
          !editable && styles.fige,
        ]}
      >
        <TextInput
          placeholderTextColor={couleurs.encre300}
          {...autres}
          editable={editable}
          secureTextEntry={secureTextEntry && !visible}
          // L'aide et l'erreur sont lues avec le libellé.
          accessibilityLabel={message ? `${libelle}. ${message}` : libelle}
          onFocus={() => setActif(true)}
          onBlur={() => setActif(false)}
          style={[styles.saisie, !editable && { color: couleurs.encre500 }, style]}
        />
        {secureTextEntry && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(visible ? 'connexion.masquer' : 'connexion.afficher')}
            onPress={() => setVisible(!visible)}
            style={styles.oeil}
          >
            <Icone nom={visible ? 'oeilBarre' : 'oeil'} taille={20} couleur={couleurs.encre500} />
          </Pressable>
        )}
      </View>
      {message !== undefined && (
        <Texte
          variante="petit"
          couleur={erreur ? 'rouge700' : 'encre500'}
          accessibilityLiveRegion={erreur ? 'polite' : 'none'}
        >
          {message}
        </Texte>
      )}
    </View>
  );
}

/** Saisie au clavier numérique : plus rapide qu'un calendrier pour une date lointaine. */
export function ChampDate({
  onChangeText,
  ...autres
}: Omit<ChampProps, 'onChangeText'> & { onChangeText: (valeur: string) => void }) {
  const { t } = useTranslation();
  return (
    <Champ
      {...autres}
      inputMode="numeric"
      maxLength={10}
      placeholder={t('commun.formatDate')}
      onChangeText={(valeur) => onChangeText(formaterSaisieDate(valeur))}
    />
  );
}

const styles = StyleSheet.create({
  groupe: { gap: 6 },
  cadre: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.carte,
  },
  actif: { borderColor: couleurs.bleu600, boxShadow: `0 0 0 1px ${couleurs.bleu600}` },
  enErreur: { borderColor: couleurs.rouge500 },
  fige: { backgroundColor: couleurs.papier },
  saisie: {
    flex: 1,
    minWidth: 0,
    padding: espaces.m,
    fontFamily: familles.moyen,
    // 16 px : en dessous, Safari zoome sur le champ.
    fontSize: 16,
    color: couleurs.encre900,
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  oeil: {
    width: CIBLE_TACTILE,
    height: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
