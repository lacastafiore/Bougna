import { couleurs } from '@bougna/ui';
import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { depuisAppareil } from '@/outils/config';
import { Icone } from './Icone';

/** Photo d'un véhicule. Absente ou illisible, un dessin la remplace. */
export function Photo({
  adresse,
  description,
  entiere = false,
  style,
}: {
  adresse: string | null;
  /** Sans description, la photo est décorative : le texte voisin nomme le véhicule. */
  description?: string;
  /** Montrée en entier, sans être recadrée. */
  entiere?: boolean;
  style?: ViewStyle;
}) {
  const [illisible, setIllisible] = useState<string | null>(null);
  return (
    <View style={[styles.cadre, style]}>
      {adresse && adresse !== illisible ? (
        <Image
          source={depuisAppareil(adresse)}
          contentFit={entiere ? 'contain' : 'cover'}
          transition={150}
          accessible={description !== undefined}
          accessibilityLabel={description}
          alt={description ?? ''}
          onError={() => setIllisible(adresse)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Icone nom="voiture" taille={40} couleur={couleurs.bleu500} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.bleu50,
  },
});
