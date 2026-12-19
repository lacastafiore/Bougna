import { couleurs, espaces, rayons } from '@bougna/ui';
import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { EST_WEB } from '@/outils/config';
import { useFormat } from '@/outils/ecran';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';

/** Bloc blanc bordé, comme dans les maquettes. */
export function Carte({
  titre,
  children,
  style,
}: {
  titre?: string;
  children: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.carte, style]}>
      {titre !== undefined && <Texte variante="sousTitre">{titre}</Texte>}
      {children}
    </View>
  );
}

/** Libellé et valeur, avec une icône facultative. */
export function Ligne({
  icone,
  libelle,
  valeur,
}: {
  icone?: NomIcone;
  libelle: string;
  valeur: string;
}) {
  return (
    <View style={styles.ligne}>
      {icone && <Icone nom={icone} taille={20} />}
      <View style={{ flex: 1 }}>
        <Texte variante="petit">{libelle}</Texte>
        <Texte variante="fort">{valeur}</Texte>
      </View>
    </View>
  );
}

// « sticky » existe sur le web seulement ; React Native ne le connaît pas.
const COLLANT = { position: 'sticky', top: espaces.l } as unknown as ViewStyle;

/** Détails à gauche et récapitulatif à droite ; l'un sous l'autre sur mobile. */
export function DeuxColonnes({
  principale,
  laterale,
}: {
  principale: ReactNode;
  laterale: ReactNode;
}) {
  const mobile = useFormat() === 'mobile';
  return (
    <View style={mobile ? styles.pile : styles.colonnes}>
      <View style={[styles.pile, !mobile && styles.large]}>{principale}</View>
      <View style={[styles.pile, !mobile && styles.etroite, !mobile && EST_WEB && COLLANT]}>
        {laterale}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    gap: espaces.m,
    padding: espaces.l,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espaces.m },
  pile: { gap: espaces.l },
  colonnes: { flexDirection: 'row', alignItems: 'flex-start', gap: espaces.xl },
  large: { flex: 1.5, minWidth: 0 },
  etroite: { flex: 1, minWidth: 0 },
});
