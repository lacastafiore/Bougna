import type { ReponseConfig } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { LigneChoix } from '@/composants/LigneChoix';
import { formaterInstant } from '@/outils/dates';
import type { Periode } from '@/outils/periode';
import { modifierRecherche } from '@/outils/recherche';
import { ChoixPeriode } from './ChoixPeriode';

/** Dates de location d'un véhicule : le calendrier barre les jours déjà pris. */
export function PeriodeVehicule({
  vehiculeId,
  periode,
  regles,
}: {
  vehiculeId: string;
  periode: Periode;
  regles: ReponseConfig;
}) {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  return (
    <View style={{ gap: espaces.s }}>
      <LigneChoix
        icone="calendrier"
        libelle={t('periode.depart')}
        valeur={formaterInstant(periode.debut)}
        onPress={() => setOuvert(true)}
      />
      <LigneChoix
        icone="calendrier"
        libelle={t('periode.retour')}
        valeur={formaterInstant(periode.fin)}
        onPress={() => setOuvert(true)}
      />
      {ouvert && (
        <ChoixPeriode
          vehiculeId={vehiculeId}
          periode={periode}
          regles={regles}
          onChoisir={(choix) => modifierRecherche({ periode: choix })}
          onFermer={() => setOuvert(false)}
        />
      )}
    </View>
  );
}
