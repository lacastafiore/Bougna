import type { ReponseResultat } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Moyenne } from '@/composants/Etoiles';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';

/** Véhicule à toucher pour le choisir, sans quitter la page. */
export function ChoixVehicule({
  vehicule: v,
  choisi,
  onPress,
  children,
}: {
  vehicule: ReponseResultat;
  /** Absent : toucher ouvre le détail. Présent : la ligne se coche. */
  choisi?: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const nom = `${v.marque} ${v.modele} ${v.annee}`;
  return (
    <Pressable
      accessibilityRole={choisi === undefined ? 'button' : 'radio'}
      accessibilityLabel={nom}
      aria-checked={choisi}
      onPress={onPress}
      style={({ pressed }) => [
        styles.cadre,
        (pressed || choisi) && { backgroundColor: couleurs.bleu50 },
        choisi && { borderColor: couleurs.bleu600 },
      ]}
    >
      <Photo adresse={v.miniature} style={styles.photo} />
      <View style={styles.textes}>
        <Texte variante="fort">{nom}</Texte>
        {v.note !== null && <Moyenne note={v.note} nbAvis={v.nbAvis} />}
        <Texte variante="petit">{[v.zone, v.ville].filter(Boolean).join(', ')}</Texte>
        <Texte variante="petit">
          {[
            v.categorie,
            t(`vehicule.boites.${v.boite}`),
            t('vehicule.places', { nombre: v.nbPlaces }),
          ].join(' · ')}
        </Texte>
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cadre: {
    flexDirection: 'row',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  photo: { width: 104 },
  textes: { flex: 1, minWidth: 0, gap: 2, padding: espaces.m },
});
