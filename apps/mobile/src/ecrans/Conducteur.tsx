import { type ReponseMoi, schemaModificationProfil } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDeposerDocument, useModifierProfil } from '@/api/requetes';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { ChampDate } from '@/composants/Champ';
import { ChoixFichier } from '@/composants/ChoixFichier';
import { depuisIso, versIso } from '@/outils/dates';
import type { FichierChoisi } from '@/outils/fichiers';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

export const estConducteurPret = (moi: ReponseMoi): boolean =>
  moi.dateNaissance !== null && moi.datePermis !== null && moi.photoPermisDeposee;

/** Dates exigées avant de réserver (US-CLI-04). */
export function DatesConducteur({ moi }: { moi: ReponseMoi }) {
  const { t } = useTranslation();
  const modification = useModifierProfil();
  const formulaire = useFormulaire({
    dateNaissance: depuisIso(moi.dateNaissance),
    datePermis: depuisIso(moi.datePermis),
  });
  const { valeurs, erreurs, changer } = formulaire;

  const envoyer = () => {
    const dateNaissance = versIso(valeurs.dateNaissance);
    const datePermis = versIso(valeurs.datePermis);
    if (!dateNaissance || !datePermis) {
      const message = t('commun.dateInvalide');
      formulaire.setErreurs({
        ...(dateNaissance ? {} : { dateNaissance: message }),
        ...(datePermis ? {} : { datePermis: message }),
      });
      return;
    }
    const corps = formulaire.valider(schemaModificationProfil, { dateNaissance, datePermis });
    if (corps) {
      modification.mutate(corps, { onSuccess: () => annoncer(t('commun.enregistre')) });
    }
  };
  return (
    <>
      <ChampDate
        libelle={t('conducteur.naissance')}
        value={valeurs.dateNaissance}
        onChangeText={(valeur) => changer('dateNaissance', valeur)}
        erreur={erreurs.dateNaissance}
        autoComplete="birthdate-full"
      />
      <ChampDate
        libelle={t('conducteur.permis')}
        value={valeurs.datePermis}
        onChangeText={(valeur) => changer('datePermis', valeur)}
        erreur={erreurs.datePermis}
      />
      <BandeauErreur erreur={modification.error} />
      <Bouton titre={t('commun.enregistrer')} onPress={envoyer} enCours={modification.isPending} />
    </>
  );
}

export function PermisConducteur({ depose }: { depose: boolean }) {
  const { t } = useTranslation();
  const [fichier, setFichier] = useState<FichierChoisi | null>(null);
  const depot = useDeposerDocument();
  const envoyer = (choisi: FichierChoisi) =>
    depot.mutate(
      { type: 'PERMIS_CONDUIRE', fichier: choisi },
      {
        onSuccess: () => {
          setFichier(null);
          annoncer(t('conducteur.envoye'));
        },
      },
    );
  return (
    <>
      {depose && <Bandeau ton="succes">{t('conducteur.photoDeposee')}</Bandeau>}
      <ChoixFichier libelle={t('conducteur.photo')} fichier={fichier} onChange={setFichier} />
      <BandeauErreur erreur={depot.error} />
      {fichier && (
        <Bouton
          titre={t('conducteur.envoyer')}
          onPress={() => envoyer(fichier)}
          enCours={depot.isPending}
        />
      )}
    </>
  );
}
