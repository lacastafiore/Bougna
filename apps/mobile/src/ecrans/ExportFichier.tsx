import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { annoncer } from '@/outils/memoire';
import { ACTIONS_EXPORT, exporterFichier } from '@/outils/partage';
import type { ActionExport, FichierExporte } from '@/outils/partage.types';

const ICONES = { enregistrer: 'telecharger', ouvrir: 'document', partager: 'echange' } as const;

/**
 * Fichier préparé par l'API : versements en CSV, ou relevé en PDF. Android demande quoi
 * en faire, les autres le proposent déjà.
 */
export function ExportFichier({
  genre,
  lire,
}: {
  genre: 'csv' | 'pdf';
  lire: () => Promise<FichierExporte>;
}) {
  const { t } = useTranslation();
  const [choix, setChoix] = useState(false);
  const export_ = useMutation({
    mutationFn: async (action: ActionExport) => exporterFichier(action, await lire()),
    onSuccess: (resultat, action) => {
      if (!choix || resultat !== 'fait') return;
      setChoix(false);
      if (action === 'enregistrer') annoncer(t('export.enregistre'));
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
        titre={t(`export.${genre}.bouton`)}
        enCours={!choix && export_.isPending}
        onPress={() => (autres.length > 0 || !premiere ? ouvrirChoix() : export_.mutate(premiere))}
      />
      {!choix && <BandeauErreur erreur={export_.error} />}
      {choix && (
        <Feuille titre={t(`export.${genre}.titre`)} onFermer={() => setChoix(false)}>
          <Texte>{`${t(`export.${genre}.texte`)} ${t('export.dossier')}`}</Texte>
          {ACTIONS_EXPORT.map((action) => (
            <Bouton
              key={action}
              genre={action === premiere ? 'principal' : 'secondaire'}
              icone={ICONES[action]}
              titre={t(action === 'ouvrir' ? `export.${genre}.ouvrir` : `export.${action}`)}
              enCours={export_.isPending && export_.variables === action}
              desactive={export_.isPending}
              onPress={() => export_.mutate(action)}
            />
          ))}
          {export_.data === 'sans_application' && (
            <Bandeau ton="attente">{t(`export.${genre}.sansApplication`)}</Bandeau>
          )}
          <BandeauErreur erreur={export_.error} />
        </Feuille>
      )}
    </>
  );
}
