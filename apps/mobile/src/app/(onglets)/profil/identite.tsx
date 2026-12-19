import { schemaDepotDocument, type StatutKyc } from '@bougna/shared';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useDeposerDocument, useDocuments, useMoi } from '@/api/requetes';
import { Bandeau, BandeauErreur, type Ton } from '@/composants/Bandeau';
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

const TONS: Record<StatutKyc, Ton> = {
  NON_SOUMIS: 'info',
  EN_ATTENTE: 'attente',
  VALIDE: 'succes',
  REJETE: 'erreur',
  SUSPENDU: 'erreur',
};

/** LOU-07, US-LOU-01. Les documents du véhicule se déposent avec l'annonce. */
export default function PageIdentite() {
  const { t } = useTranslation();
  const moi = useMoi();
  const documents = useDocuments();
  if (moi.data && !moi.data.roles.includes('LOUEUR')) return <Redirect href="/profil" />;

  const erreur = moi.error ?? documents.error;
  const pieces = documents.data?.filter(({ type }) => type === 'PIECE_IDENTITE');
  const reessayer = () => {
    void moi.refetch();
    void documents.refetch();
  };
  if (!moi.data || !pieces) {
    return (
      <PageProfil titre={t('identite.titre')}>
        {erreur ? <EtatErreur erreur={erreur} reessayer={reessayer} /> : <Squelette />}
      </PageProfil>
    );
  }
  const { statutKyc } = moi.data;
  return (
    <PageProfil titre={t('identite.titre')}>
      <Bandeau ton={TONS[statutKyc]} titre={t(`identite.statuts.${statutKyc}.titre`)}>
        {t(`identite.statuts.${statutKyc}.texte`)}
      </Bandeau>
      {pieces.length > 0 && (
        <View style={{ gap: 12 }}>
          <Texte variante="etiquette">{t('identite.deposees')}</Texte>
          {pieces.map((piece) => (
            <View key={piece.id}>
              <Texte variante="fort">{t(`identite.documents.${piece.statut}`)}</Texte>
              <Texte variante="petit">
                {t('identite.deposee', {
                  date: depuisIso(piece.deposeLe),
                  expiration: depuisIso(piece.dateExpiration),
                })}
              </Texte>
              {piece.motifRejet !== null && (
                <Texte couleur="rouge700">{t('identite.motif', { motif: piece.motifRejet })}</Texte>
              )}
            </View>
          ))}
        </View>
      )}
      <Texte>{t('identite.intro')}</Texte>
      <Depot />
      <Texte variante="petit">{t('identite.vehicules')}</Texte>
    </PageProfil>
  );
}

function Depot() {
  const { t } = useTranslation();
  const [fichier, setFichier] = useState<FichierChoisi | null>(null);
  const formulaire = useFormulaire({ dateExpiration: '' });
  const { valeurs, erreurs } = formulaire;
  const depot = useDeposerDocument();

  const envoyer = () => {
    const dateExpiration = versIso(valeurs.dateExpiration);
    if (!dateExpiration || !fichier) {
      formulaire.setErreurs({
        ...(dateExpiration ? {} : { dateExpiration: t('commun.dateInvalide') }),
        ...(fichier ? {} : { fichier: t('fichier.obligatoire') }),
      });
      return;
    }
    const type = 'PIECE_IDENTITE' as const;
    if (!formulaire.valider(schemaDepotDocument, { type, dateExpiration })) return;
    depot.mutate(
      { type, fichier, dateExpiration },
      {
        onSuccess: () => {
          setFichier(null);
          formulaire.changer('dateExpiration', '');
          annoncer(t('identite.envoye'));
        },
      },
    );
  };
  return (
    <>
      <ChoixFichier
        libelle={t('identite.fichier')}
        fichier={fichier}
        onChange={(choisi) => {
          setFichier(choisi);
          formulaire.setErreurs(({ fichier: _corrige, ...autres }) => autres);
        }}
        erreur={erreurs.fichier}
      />
      <ChampDate
        libelle={t('identite.expiration')}
        value={valeurs.dateExpiration}
        onChangeText={(valeur) => formulaire.changer('dateExpiration', valeur)}
        erreur={erreurs.dateExpiration}
      />
      <BandeauErreur erreur={depot.error} />
      <Bouton titre={t('identite.envoyer')} onPress={envoyer} enCours={depot.isPending} />
    </>
  );
}
