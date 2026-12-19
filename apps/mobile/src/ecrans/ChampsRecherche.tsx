import type { ReponseConfig, ReponseReferentiels } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { LigneChoix } from '@/composants/LigneChoix';
import type { Criteres } from '@/outils/criteres';
import { formaterInstant } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { modifierRecherche, nommerLieu } from '@/outils/recherche';
import { ChoixLieu } from './ChoixLieu';
import { ChoixPeriode } from './ChoixPeriode';

/** Lieu, départ et retour de la recherche en cours (CLI-01 et CLI-02). */
export function ChampsRecherche({
  criteres: { lieu, periode },
  regles,
  villes = [],
}: {
  criteres: Criteres;
  regles: ReponseConfig;
  villes?: ReponseReferentiels['villes'];
}) {
  const { t } = useTranslation();
  const mobile = useFormat() === 'mobile';
  const [ouvert, setOuvert] = useState<'lieu' | 'periode' | null>(null);
  const fermer = () => setOuvert(null);
  const colonne = { flex: mobile ? undefined : 1 };
  return (
    <View style={{ flexDirection: mobile ? 'column' : 'row', gap: espaces.s }}>
      <View style={colonne}>
        <LigneChoix
          icone="lieu"
          libelle={t('lieu.libelle')}
          valeur={nommerLieu(lieu, villes)}
          onPress={() => setOuvert('lieu')}
        />
      </View>
      <View style={colonne}>
        <LigneChoix
          icone="calendrier"
          libelle={t('periode.du')}
          valeur={formaterInstant(periode.debut)}
          onPress={() => setOuvert('periode')}
        />
      </View>
      <View style={colonne}>
        <LigneChoix
          icone="calendrier"
          libelle={t('periode.au')}
          valeur={formaterInstant(periode.fin)}
          onPress={() => setOuvert('periode')}
        />
      </View>
      {ouvert === 'lieu' && (
        <ChoixLieu
          lieu={lieu}
          villes={villes}
          rayonParDefaut={regles.rechercheRayonKm}
          onChoisir={(choix) => modifierRecherche({ lieu: choix })}
          onFermer={fermer}
        />
      )}
      {ouvert === 'periode' && (
        <ChoixPeriode
          periode={periode}
          regles={regles}
          onChoisir={(choix) => modifierRecherche({ periode: choix })}
          onFermer={fermer}
        />
      )}
    </View>
  );
}
