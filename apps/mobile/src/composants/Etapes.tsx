import { couleurs, espaces } from '@bougna/ui';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Icone } from './Icone';
import { Texte } from './Texte';

const ETAPES = ['resume', 'conducteur', 'paiement'] as const;

/** Avancement du tunnel de réservation : « ✓ Résumé — 2 Conducteur — 3 Paiement ». */
export function Etapes({ actuelle }: { actuelle: (typeof ETAPES)[number] }) {
  const { t } = useTranslation();
  const rang = ETAPES.indexOf(actuelle);
  return (
    <View
      accessible
      accessibilityLabel={t('tunnel.etape', {
        numero: rang + 1,
        total: ETAPES.length,
        nom: t(`tunnel.etapes.${actuelle}`),
      })}
      style={styles.ligne}
    >
      {ETAPES.map((etape, i) => (
        <View key={etape} style={styles.etape}>
          <View style={[styles.rond, i <= rang && { backgroundColor: couleurs.bleu600 }]}>
            {i < rang ? (
              <Icone nom="coche" taille={14} couleur={couleurs.carte} />
            ) : (
              <Texte variante="petit" couleur={i === rang ? 'carte' : 'encre700'}>
                {i + 1}
              </Texte>
            )}
          </View>
          <Texte variante="petit" couleur={i === rang ? 'encre900' : 'encre500'}>
            {t(`tunnel.etapes.${etape}`)}
          </Texte>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.l },
  etape: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rond: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.trait,
  },
});
