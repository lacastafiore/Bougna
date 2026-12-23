import { couleurs } from '@bougna/ui';
import { StyleSheet, View } from 'react-native';
import { familles, Texte } from './Texte';

/** Pastille rouge posée sur une icône. Le nombre est dit par le libellé du bouton. */
export function Compteur({ nombre }: { nombre: number }) {
  if (nombre === 0) return null;
  return (
    <View style={styles.compteur}>
      <Texte style={styles.nombre}>{nombre > 9 ? '9+' : nombre}</Texte>
    </View>
  );
}

const styles = StyleSheet.create({
  compteur: {
    position: 'absolute',
    top: -6,
    left: 12,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.rouge700,
  },
  nombre: { color: couleurs.carte, fontFamily: familles.fort, fontSize: 11, lineHeight: 14 },
});
