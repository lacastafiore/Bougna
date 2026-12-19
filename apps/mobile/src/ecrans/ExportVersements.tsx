import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { lireReleve } from '@/api/loueur';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { annoncer } from '@/outils/memoire';
import { ACTIONS_EXPORT, exporterCsv } from '@/outils/partage';
import type { ActionExport } from '@/outils/partage.types';

const ICONES = { enregistrer: 'telecharger', ouvrir: 'document', partager: 'echange' } as const;

/** LOU-05 : relevé CSV. Android demande quoi faire du fichier, les autres le proposent déjà. */
export function ExportVersements() {
  const { t } = useTranslation();
  const [choix, setChoix] = useState(false);
  const export_ = useMutation({
    mutationFn: async (action: ActionExport) =>
      exporterCsv(action, 'versements-bougna.csv', await lireReleve()),
    onSuccess: (resultat, action) => {
      if (!choix || resultat !== 'fait') return;
      setChoix(false);
      if (action === 'enregistrer') annoncer(t('revenus.exportEnregistre'));
    },
  });
  const [premiere, ...autres] = ACTIONS_EXPORT;
  const ouvrirChoix = () => {
    export_.reset();
    setChoix(true);
  };
  return (
    <>
      <Bouton
        genre="secondaire"
        icone="telecharger"
        titre={t('revenus.exporter')}
        enCours={!choix && export_.isPending}
        onPress={() => (autres.length > 0 || !premiere ? ouvrirChoix() : export_.mutate(premiere))}
      />
      {!choix && <BandeauErreur erreur={export_.error} />}
      {choix && (
        <Feuille titre={t('revenus.exportTitre')} onFermer={() => setChoix(false)}>
          <Texte>{t('revenus.exportTexte')}</Texte>
          {ACTIONS_EXPORT.map((action) => (
            <Bouton
              key={action}
              genre={action === premiere ? 'principal' : 'secondaire'}
              icone={ICONES[action]}
              titre={t(`revenus.exportActions.${action}`)}
              enCours={export_.isPending && export_.variables === action}
              desactive={export_.isPending}
              onPress={() => export_.mutate(action)}
            />
          ))}
          {export_.data === 'sans_application' && (
            <Bandeau ton="attente">{t('revenus.exportSansApplication')}</Bandeau>
          )}
          <BandeauErreur erreur={export_.error} />
        </Feuille>
      )}
    </>
  );
}
