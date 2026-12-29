import type { ReponseFiche } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useAvisVehicule } from '@/api/avis';
import { useDevis, useFiche } from '@/api/location';
import { useMoi } from '@/api/requetes';
import { choisirEspace, useSession } from '@/api/session';
import { Badge } from '@/composants/Badge';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes, Ligne } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Moyenne } from '@/composants/Etoiles';
import { Icone } from '@/composants/Icone';
import { Texte } from '@/composants/Texte';
import { AvisPublic, ListeAvis } from '@/ecrans/Avis';
import { Galerie } from '@/ecrans/Galerie';
import { PeriodeVehicule } from '@/ecrans/PeriodeVehicule';
import { Politique, Prix } from '@/ecrans/Prix';
import { estPris, Similaires } from '@/ecrans/Similaires';
import { useFormat } from '@/outils/ecran';
import { seConnecter } from '@/outils/memoire';
import { formaterMontant } from '@/outils/montants';
import { messageErreur, nommerJours } from '@/outils/messages';
import { useRecherche } from '@/outils/recherche';

/** CLI-03 : fiche du véhicule et prix aux dates choisies. */
export default function PageVehicule() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const mobile = useFormat() === 'mobile';
  const { statut, espace } = useSession();
  const { data: moi } = useMoi();
  const { data: fiche, error, refetch } = useFiche(id);
  const { criteres, regles, erreur, reessayer } = useRecherche();
  const devis = useDevis(id, criteres?.periode);

  if (!fiche || !criteres || !regles) {
    const blocage = fiche ? erreur : error;
    return (
      <Ecran retour="/recherche" largeur={1120}>
        {blocage ? (
          <EtatErreur
            erreur={blocage}
            reessayer={() => {
              void refetch();
              reessayer();
            }}
          />
        ) : (
          <Squelette hauteurs={[220, 30, 120, 160]} />
        )}
      </Ecran>
    );
  }

  const reserver = () => {
    if (statut !== 'connecte') {
      return seConnecter(router, { pathname: '/recherche/[id]', params: { id } });
    }
    // Sans profil client, la page suivante propose de l'activer.
    if (espace !== 'client' && moi?.roles.includes('CLIENT')) void choisirEspace('client');
    router.push({ pathname: '/recherche/[id]/reserver', params: { id } });
  };
  // Un prix resté en mémoire ne vaut plus rien si le véhicule vient d'être pris.
  const prix = devis.error ? undefined : devis.data;
  const bouton = <Bouton titre={t('vehicule.reserver')} onPress={reserver} desactive={!prix} />;
  return (
    <Ecran
      titre={`${fiche.marque} ${fiche.modele} ${fiche.annee}`}
      retour="/recherche"
      largeur={1120}
      pied={
        mobile ? (
          <>
            <View style={{ flex: 1 }}>
              <Texte variante="fort">
                {prix
                  ? formaterMontant(prix.montantTotal)
                  : t('vehicule.parJour', { prix: formaterMontant(fiche.prixJour) })}
              </Texte>
              {prix && <Texte variante="petit">{nommerJours(prix.nbJours)}</Texte>}
              {devis.error && (
                <Texte variante="petit" couleur="rouge700">
                  {messageErreur(devis.error)}
                </Texte>
              )}
            </View>
            {bouton}
          </>
        ) : undefined
      }
    >
      {estPris(devis.error) && <Similaires vehiculeId={id} periode={criteres.periode} />}
      <DeuxColonnes
        principale={<Details fiche={fiche} />}
        laterale={
          <Carte titre={t('prix.titre')}>
            <PeriodeVehicule vehiculeId={id} periode={criteres.periode} regles={regles} />
            {prix ? (
              <>
                <Prix montants={prix} />
                <View style={{ gap: espaces.xs }}>
                  <Texte variante="fort">{t('prix.annulation')}</Texte>
                  <Politique montants={prix} />
                </View>
              </>
            ) : devis.error ? (
              <>
                <BandeauErreur erreur={devis.error} />
                <Bouton
                  genre="secondaire"
                  titre={t('commun.reessayer')}
                  enCours={devis.isFetching}
                  onPress={() => void devis.refetch()}
                />
              </>
            ) : (
              <Squelette hauteurs={[24, 24, 40]} />
            )}
            {!mobile && bouton}
          </Carte>
        }
      />
    </Ecran>
  );
}

function Details({ fiche: f }: { fiche: ReponseFiche }) {
  const { t } = useTranslation();
  const climatisation = t('vehicule.climatisation');
  const equipements = [
    ...(f.climatisation ? [climatisation] : []),
    ...f.equipements.map(({ libelle }) => libelle).filter((libelle) => libelle !== climatisation),
  ];
  const conditions = [
    t('vehicule.ageMin', { age: f.ageMin }),
    t('vehicule.permis', { annees: f.anciennetePermisAns }),
    ...(f.prixKmSupp === null
      ? []
      : [t('vehicule.kmSupp', { prix: formaterMontant(f.prixKmSupp) })]),
  ];
  return (
    <>
      <Galerie photos={f.photos} />
      <View style={{ gap: espaces.s }}>
        <View style={styles.ligne}>
          <Icone nom="lieu" taille={18} />
          <Texte style={{ flex: 1 }}>{[f.zone, f.ville].filter(Boolean).join(', ')}</Texte>
          {f.note !== null && <Moyenne note={f.note} nbAvis={f.nbAvis} />}
        </View>
        <Badge
          ton={f.modeReservation === 'INSTANTANEE' ? 'succes' : 'attente'}
          texte={t(`vehicule.modes.${f.modeReservation}`)}
        />
        <Texte variante="petit">{t(`vehicule.modesAide.${f.modeReservation}`)}</Texte>
      </View>
      <Carte>
        <View style={styles.grille}>
          <Case>
            <Ligne
              icone="boite"
              libelle={t('vehicule.boite')}
              valeur={t(`vehicule.boites.${f.boite}`)}
            />
          </Case>
          <Case>
            <Ligne
              icone="carburant"
              libelle={t('vehicule.carburant')}
              valeur={t(`vehicule.carburants.${f.carburant}`)}
            />
          </Case>
          <Case>
            <Ligne
              icone="profil"
              libelle={t('vehicule.capacite')}
              valeur={[
                t('vehicule.places', { nombre: f.nbPlaces }),
                t('vehicule.portes', { nombre: f.nbPortes }),
              ].join(', ')}
            />
          </Case>
          <Case>
            <Ligne
              icone="route"
              libelle={t('vehicule.kilometrage')}
              valeur={
                f.kilometrageInclusJour === null
                  ? t('vehicule.kilometrageIllimite')
                  : t('vehicule.kilometrageJour', { nombre: f.kilometrageInclusJour })
              }
            />
          </Case>
        </View>
      </Carte>
      {f.description !== null && (
        <Carte titre={t('vehicule.description')}>
          <Texte>{f.description}</Texte>
        </Carte>
      )}
      {equipements.length > 0 && (
        <Carte titre={t('vehicule.equipements')}>
          <View style={styles.grille}>
            {equipements.map((libelle) => (
              <Case key={libelle}>
                <View style={styles.ligne}>
                  <Icone nom="coche" taille={18} />
                  <Texte style={{ flex: 1 }}>{libelle}</Texte>
                </View>
              </Case>
            ))}
          </View>
        </Carte>
      )}
      <Carte titre={t('vehicule.conditions')}>
        {conditions.map((condition) => (
          <Texte key={condition}>{condition}</Texte>
        ))}
      </Carte>
      <Carte>
        <Ligne
          icone="profil"
          libelle={t(f.loueur.professionnel ? 'vehicule.loueurPro' : 'vehicule.loueurParticulier')}
          valeur={f.loueur.nom}
        />
        {f.loueur.note !== null && <Moyenne note={f.loueur.note} nbAvis={f.loueur.nbAvis} />}
      </Carte>
      <AvisVehicule id={f.id} />
    </>
  );
}

function AvisVehicule({ id }: { id: string }) {
  const { t } = useTranslation();
  const requete = useAvisVehicule(id);
  return (
    <Carte titre={t('avis.duVehicule')}>
      <ListeAvis
        requete={requete}
        vide={<Texte>{t('avis.aucunVehicule')}</Texte>}
        rendre={(avis) => <AvisPublic avis={avis} />}
      />
    </Carte>
  );
}

/** Une case sur deux colonnes. */
function Case({ children }: { children: ReactNode }) {
  return <View style={styles.case}>{children}</View>;
}

const styles = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
  grille: { flexDirection: 'row', flexWrap: 'wrap', rowGap: espaces.m },
  case: { width: '50%', paddingRight: espaces.s },
});
