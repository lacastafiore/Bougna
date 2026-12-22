import type { ReponseAnnonce, ReponseConfig } from '@bougna/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAgirAnnonce, useAnnonce, useLoueurAJour } from '@/api/loueur';
import { useConfig, useMoi } from '@/api/requetes';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { DocumentsAnnonce } from '@/ecrans/DocumentsAnnonce';
import { PhotosAnnonce } from '@/ecrans/PhotosAnnonce';
import { estASoumettre, estDocumentVehicule, etatAnnonce, TONS_ANNONCE } from '@/outils/annonce';
import { annoncer } from '@/outils/memoire';
import { formaterMontant } from '@/outils/montants';

/** LOU-02 : suivi d'une annonce, photos, documents et publication. */
export default function PageAnnonce() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  useLoueurAJour();
  const annonce = useAnnonce(id, true);
  const config = useConfig();
  const erreur = annonce.error ?? config.error;
  return (
    <Ecran titre={t('annonce.titre')} retour={() => router.dismissTo('/annonces')} largeur={1000}>
      {annonce.data && config.data ? (
        <>
          <BandeauErreur erreur={annonce.error} />
          <Detail annonce={annonce.data} regles={config.data} />
        </>
      ) : erreur ? (
        <EtatErreur
          erreur={erreur}
          reessayer={() => {
            void annonce.refetch();
            void config.refetch();
          }}
        />
      ) : (
        <Squelette hauteurs={[180, 220, 220]} />
      )}
    </Ecran>
  );
}

function Detail({ annonce: a, regles }: { annonce: ReponseAnnonce; regles: ReponseConfig }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: moi } = useMoi();
  const [archiver, setArchiver] = useState(false);
  const etat = etatAnnonce(a);
  const { id } = a;
  // La recherche ne montre que les annonces des loueurs vérifiés.
  const invisible = etat === 'PUBLIEE' && moi !== undefined && moi.statutKyc !== 'VALIDE';
  return (
    <>
      <Carte titre={`${a.marque} ${a.modele} ${a.annee}`}>
        <Badge ton={TONS_ANNONCE[etat]} texte={t(`annonces.etats.${etat}`)} />
        {invisible ? (
          <Bandeau ton="attention">{t('annonce.invisible')}</Bandeau>
        ) : (
          <Texte>{t(`annonce.explications.${etat}`)}</Texte>
        )}
        {a.motifRefus !== null && (etat === 'REFUSEE' || etat === 'BLOQUEE') && (
          <Texte couleur="rouge700">{t('annonce.motif', { motif: a.motifRefus })}</Texte>
        )}
        <Texte variante="fort" couleur="bleu700">
          {t('vehicule.parJour', { prix: formaterMontant(a.prixJour) })}
        </Texte>
        <Publication annonce={a} regles={regles} />
      </Carte>
      <DeuxColonnes
        principale={<PhotosAnnonce annonce={a} regles={regles} />}
        laterale={
          <>
            <DocumentsAnnonce annonce={a} />
            {etat !== 'ARCHIVEE' && (
              <Carte>
                <Bouton
                  genre="secondaire"
                  titre={t('annonce.modifier')}
                  onPress={() =>
                    router.push({ pathname: '/annonces/[id]/modifier', params: { id } })
                  }
                />
                <Bouton
                  genre="secondaire"
                  icone="calendrier"
                  titre={t('annonce.calendrier')}
                  onPress={() =>
                    router.navigate({
                      pathname: '/calendrier',
                      params: { vehicule: id, annonce: id },
                    })
                  }
                />
                <Bouton
                  genre="lien"
                  titre={t('annonce.archiver')}
                  onPress={() => setArchiver(true)}
                />
              </Carte>
            )}
          </>
        }
      />
      {archiver && <Archiver id={id} onFermer={() => setArchiver(false)} />}
    </>
  );
}

/** Ce qu'il manque, puis l'action permise par le statut (section 11). */
function Publication({ annonce: a, regles }: { annonce: ReponseAnnonce; regles: ReponseConfig }) {
  const { t } = useTranslation();
  const action = useAgirAnnonce(a.id);
  const etat = etatAnnonce(a);
  const { nbPhotosValide, documentsManquants } = a.aCompleter;
  const agir = (demande: 'submit' | 'pause' | 'resume', message: string) =>
    action.mutate(demande, { onSuccess: () => annoncer(message) });
  const manques = [
    ...(nbPhotosValide
      ? []
      : [t('annonce.restePhotos', { minimum: regles.photosMin, nombre: a.photos.length })]),
    ...documentsManquants
      .filter(estDocumentVehicule)
      .map((type) => t('annonce.resteDocument', { document: t(`annonce.typesDocuments.${type}`) })),
  ];
  return (
    <>
      {estASoumettre(etat) && (
        <>
          {manques.length > 0 && <Texte variante="etiquette">{t('annonce.reste')}</Texte>}
          {manques.map((manque) => (
            <Texte key={manque}>{`• ${manque}`}</Texte>
          ))}
          <Bouton
            titre={t('annonce.envoyer')}
            desactive={manques.length > 0}
            enCours={action.isPending}
            onPress={() => agir('submit', t('annonce.envoyee'))}
          />
        </>
      )}
      {etat === 'PUBLIEE' && (
        <Bouton
          genre="secondaire"
          titre={t('annonce.pause')}
          enCours={action.isPending}
          onPress={() => agir('pause', t('annonce.miseEnPause'))}
        />
      )}
      {etat === 'PAUSE' && (
        <Bouton
          titre={t('annonce.republier')}
          enCours={action.isPending}
          onPress={() => agir('resume', t('annonce.republiee'))}
        />
      )}
      <BandeauErreur erreur={action.error} />
    </>
  );
}

function Archiver({ id, onFermer }: { id: string; onFermer: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const action = useAgirAnnonce(id);
  return (
    <Feuille
      titre={t('annonce.archiverTitre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={action.error} />
          <Bouton
            genre="danger"
            titre={t('annonce.archiver')}
            enCours={action.isPending}
            onPress={() =>
              action.mutate('archiver', {
                onSuccess: () => {
                  annoncer(t('annonce.archivee'));
                  onFermer();
                  router.dismissTo('/annonces');
                },
              })
            }
          />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Texte>{t('annonce.archiverTexte')}</Texte>
    </Feuille>
  );
}
