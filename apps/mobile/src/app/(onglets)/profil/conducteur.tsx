import { type ReponseMoi, schemaModificationProfil } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDeposerDocument, useModifierProfil, useMoi } from '@/api/requetes';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { ChampDate } from '@/composants/Champ';
import { ChoixFichier } from '@/composants/ChoixFichier';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { PageProfil } from '@/composants/PageProfil';
import { Texte } from '@/composants/Texte';
import { depuisIso, versIso } from '@/outils/dates';
import type { FichierChoisi } from '@/outils/fichiers';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

/** CLI-06, US-CLI-04 : dates et photo du permis, exigées avant de réserver. */
export default function PageConducteur() {
  const { t } = useTranslation();
  const { data, error, refetch } = useMoi();
  return (
    <PageProfil titre={t('conducteur.titre')}>
      <Texte>{t('conducteur.intro')}</Texte>
      {data ? (
        <>
          <Dates moi={data} />
          <Permis depose={data.photoPermisDeposee} />
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[70, 70, 50, 120]} />
      )}
    </PageProfil>
  );
}

function Dates({ moi }: { moi: ReponseMoi }) {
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

function Permis({ depose }: { depose: boolean }) {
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
