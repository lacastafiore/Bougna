import { couleurs, espaces, rayons } from '@bougna/ui';
import { Children, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Icone, type NomIcone } from './Icone';
import { Texte } from './Texte';

/** Liste de lignes à toucher, comme dans la maquette du profil. */
export function GroupeReglages({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={{ gap: espaces.s }}>
      <Texte variante="etiquette">{titre}</Texte>
      <View style={styles.liste}>
        {Children.toArray(children).map((ligne, index) => (
          <View key={index} style={index > 0 && styles.separation}>
            {ligne}
          </View>
        ))}
      </View>
    </View>
  );
}

export function LigneReglage({
  icone,
  titre,
  aide,
  onPress,
  danger = false,
  actif = false,
  enCours = false,
}: {
  icone: NomIcone;
  titre: string;
  aide?: string;
  onPress: () => void;
  danger?: boolean;
  /** Page affichée à droite, sur grand écran. */
  actif?: boolean;
  enCours?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: enCours, selected: actif, disabled: enCours }}
      disabled={enCours}
      onPress={onPress}
      style={({ pressed }) => [styles.ligne, (pressed || actif) && styles.actif]}
    >
      <Icone nom={icone} taille={20} couleur={danger ? couleurs.rouge700 : couleurs.bleu600} />
      <View style={{ flex: 1 }}>
        <Texte variante="fort" couleur={danger ? 'rouge700' : 'encre900'}>
          {titre}
        </Texte>
        {aide !== undefined && <Texte variante="petit">{aide}</Texte>}
      </View>
      {enCours ? (
        <ActivityIndicator color={couleurs.bleu600} />
      ) : (
        <Icone nom="suite" taille={18} couleur={couleurs.encre300} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  liste: {
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
    overflow: 'hidden',
  },
  separation: { borderTopWidth: 1, borderTopColor: couleurs.trait },
  ligne: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    paddingHorizontal: espaces.l,
    paddingVertical: espaces.m,
  },
  actif: { backgroundColor: couleurs.bleu50 },
});
