import { StyleSheet, Text, View } from 'react-native';
import { API_PREFIX } from '@bougna/shared';
import { couleurs, rayons } from '@bougna/ui';

export default function Accueil() {
  return (
    <View style={styles.page}>
      <View style={styles.carte}>
        <Text style={styles.titre}>Bougna</Text>
        <Text style={styles.texte}>
          Socle en place. Les écrans CLI, LOU et GEN arrivent à l&apos;étape 5.
        </Text>
        <Text style={styles.discret}>API attendue sur {API_PREFIX}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: couleurs.papier,
  },
  carte: {
    width: '100%',
    maxWidth: 420,
    padding: 24,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
    borderWidth: 1,
    borderColor: couleurs.trait,
    gap: 8,
  },
  titre: { fontSize: 28, fontWeight: '800', color: couleurs.bleu600 },
  texte: { fontSize: 16, color: couleurs.encre900 },
  discret: { fontSize: 14, color: couleurs.encre500 },
});
