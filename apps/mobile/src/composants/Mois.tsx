import { espaces } from '@bougna/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { decalerMois, formaterMois, semainesDuMois } from '@/outils/dates';
import { BoutonIcone } from './BoutonIcone';
import { Texte } from './Texte';

/** Nom du mois AAAA-MM, entre deux flèches. */
export function EnTeteMois({
  mois,
  premier,
  dernier,
  onChanger,
}: {
  mois: string;
  /** On ne remonte pas avant ce mois. Absent : le passé reste consultable. */
  premier?: string;
  /** On ne va pas après ce mois. */
  dernier?: string;
  onChanger: (mois: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.entete}>
      <BoutonIcone
        icone="retour"
        libelle={t('periode.moisPrecedent')}
        desactive={premier !== undefined && mois <= premier}
        onPress={() => onChanger(decalerMois(mois, -1))}
      />
      <Texte variante="fort" style={styles.mois} accessibilityLiveRegion="polite">
        {formaterMois(mois)}
      </Texte>
      <BoutonIcone
        icone="suite"
        libelle={t('periode.moisSuivant')}
        desactive={dernier !== undefined && mois >= dernier}
        onPress={() => onChanger(decalerMois(mois, 1))}
      />
    </View>
  );
}

/** Semaines du lundi au dimanche ; chaque écran dessine ses jours. */
export function GrilleMois({
  mois,
  rendre,
}: {
  mois: string;
  rendre: (jour: string) => ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View>
      <View style={styles.semaine} aria-hidden importantForAccessibility="no-hide-descendants">
        {t('periode.joursSemaine')
          .split(' ')
          .map((lettre, i) => (
            <Texte key={i} variante="petit" style={styles.lettre}>
              {lettre}
            </Texte>
          ))}
      </View>
      {semainesDuMois(mois).map((semaine, i) => (
        <View key={i} style={styles.semaine}>
          {semaine.map((jour, j) => (
            <View key={j} style={{ flex: 1 }}>
              {jour && rendre(jour)}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center' },
  mois: { flex: 1, textAlign: 'center', textTransform: 'capitalize' },
  semaine: { flexDirection: 'row' },
  lettre: { flex: 1, textAlign: 'center', paddingBottom: espaces.xs },
});
