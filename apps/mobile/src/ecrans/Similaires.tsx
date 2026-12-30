import type { ReponseResultat } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ErreurApi } from '@/api/erreurs';
import { useSimilaires } from '@/api/location';
import { Texte } from '@/composants/Texte';
import { useFormat } from '@/outils/ecran';
import type { Periode } from '@/outils/periode';
import { CarteVehicule } from './CarteVehicule';

/** Le véhicule existe, mais pas à ces dates : c'est là que d'autres peuvent aider. */
export const estPris = (erreur: unknown): boolean =>
  erreur instanceof ErreurApi &&
  ['VEHICULE_INDISPONIBLE', 'PAPIERS_EXPIRENT'].includes(erreur.code);

/** Sur la page d'un véhicule qui n'est pas libre. Rien ne s'affiche sans proposition. */
export function Similaires({ vehiculeId, periode }: { vehiculeId: string; periode: Periode }) {
  const { t } = useTranslation();
  const { data } = useSimilaires(vehiculeId, periode);
  if (!data?.length) return null;
  return (
    <View style={{ gap: espaces.m }}>
      <View style={{ gap: espaces.xs }}>
        <Texte variante="sousTitre">{t('similaires.titre')}</Texte>
        <Texte variante="petit">{t('similaires.texte')}</Texte>
      </View>
      <Rangee vehicules={data} />
    </View>
  );
}

/** Une ligne qui défile sur téléphone, plusieurs cartes côte à côte ailleurs. */
function Rangee({ vehicules }: { vehicules: ReponseResultat[] }) {
  const mobile = useFormat() === 'mobile';
  const cartes = vehicules.map((vehicule) => (
    <View key={vehicule.id} style={styles.carte}>
      <CarteVehicule vehicule={vehicule} vertical />
    </View>
  ));
  return mobile ? (
    <ScrollView horizontal contentContainerStyle={styles.rangee}>
      {cartes}
    </ScrollView>
  ) : (
    <View style={[styles.rangee, { flexWrap: 'wrap' }]}>{cartes}</View>
  );
}

const styles = StyleSheet.create({
  rangee: { flexDirection: 'row', gap: espaces.m },
  carte: { width: 204 },
});
