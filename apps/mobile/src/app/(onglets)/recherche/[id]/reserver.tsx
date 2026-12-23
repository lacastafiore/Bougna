import type { ReponseConfig, ReponseFiche, ReponseMoi } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, View } from 'react-native';
import { ErreurApi } from '@/api/erreurs';
import { useDevis, useFiche, useReserver } from '@/api/location';
import { useAjouterRole, useMoi } from '@/api/requetes';
import { choisirEspace, useSession } from '@/api/session';
import { AMontrer } from '@/composants/AMontrer';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes } from '@/composants/Carte';
import { Case } from '@/composants/Case';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Etapes } from '@/composants/Etapes';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';
import { DatesConducteur, estConducteurPret, PermisConducteur } from '@/ecrans/Conducteur';
import { PeriodeVehicule } from '@/ecrans/PeriodeVehicule';
import { Politique, Prix } from '@/ecrans/Prix';
import type { Criteres } from '@/outils/criteres';
import { EST_WEB } from '@/outils/config';
import { depuisIso } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { useCleIdempotence } from '@/outils/idempotence';
import { seConnecter } from '@/outils/memoire';
import { nommerJours } from '@/outils/messages';
import { formaterMontant } from '@/outils/montants';
import { useRecherche } from '@/outils/recherche';

/** CLI-04 : résumé, conducteur, puis création de la réservation. */
export default function PageReserver() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const connecte = useSession((s) => s.statut === 'connecte');
  const moi = useMoi();
  const fiche = useFiche(id);
  const { criteres, regles, erreur: erreurRecherche, reessayer } = useRecherche();
  const activation = useAjouterRole();
  const retour = { pathname: '/recherche/[id]', params: { id } } as const;

  if (connecte && moi.data?.roles.includes('CLIENT') && fiche.data && criteres && regles) {
    return <Tunnel moi={moi.data} fiche={fiche.data} criteres={criteres} regles={regles} />;
  }
  const erreur = moi.error ?? fiche.error ?? erreurRecherche;
  return (
    <Ecran titre={t('tunnel.titre')} retour={retour}>
      {!connecte ? (
        <EtatVide icone="profil" titre={t('tunnel.visiteur')} texte={t('tunnel.visiteurTexte')}>
          <Bouton titre={t('connexion.valider')} onPress={() => seConnecter(router, retour)} />
        </EtatVide>
      ) : moi.data && !moi.data.roles.includes('CLIENT') ? (
        <EtatVide
          icone="profil"
          titre={t('tunnel.profilClient')}
          texte={t('tunnel.profilClientTexte')}
        >
          <BandeauErreur erreur={activation.error} />
          <Bouton
            titre={t('tunnel.activer')}
            enCours={activation.isPending}
            onPress={() =>
              activation.mutate(
                { role: 'CLIENT' },
                { onSuccess: () => void choisirEspace('client') },
              )
            }
          />
        </EtatVide>
      ) : erreur ? (
        <EtatErreur
          erreur={erreur}
          reessayer={() => {
            void moi.refetch();
            void fiche.refetch();
            reessayer();
          }}
        />
      ) : (
        <Squelette hauteurs={[30, 110, 160]} />
      )}
    </Ecran>
  );
}

function Tunnel({
  moi,
  fiche,
  criteres: { periode },
  regles,
}: {
  moi: ReponseMoi;
  fiche: ReponseFiche;
  criteres: Criteres;
  regles: ReponseConfig;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const mobile = useFormat() === 'mobile';
  const [etape, setEtape] = useState<'resume' | 'conducteur'>('resume');
  const [accepte, setAccepte] = useState(false);
  /** Nombre d'essais sans la case cochée : chacun ramène la page jusqu'à elle. */
  const [oublis, setOublis] = useState(0);
  const devis = useDevis(fiche.id, periode);
  const reservation = useReserver();
  const cle = useCleIdempotence();
  const page = { pathname: '/recherche/[id]', params: { id: fiche.id } } as const;
  const prix = devis.error ? undefined : devis.data;
  const pret = estConducteurPret(moi);
  const lieu = [fiche.zone, fiche.ville].filter(Boolean).join(', ');

  const reserver = () => {
    const corps = {
      vehiculeId: fiche.id,
      ...periode,
      lieuPrise: lieu,
      lieuRetour: lieu,
      conditionsAnnulationAcceptees: true as const,
    };
    reservation.mutate(
      { corps, cle: cle(corps) },
      {
        onSuccess: ({ id }) => {
          // Le retour ne doit pas rouvrir un tunnel déjà terminé.
          router.dismissTo('/recherche');
          router.navigate(
            { pathname: '/reservations/[id]/paiement', params: { id } },
            { withAnchor: true },
          );
        },
      },
    );
  };
  const avancer = () => {
    if (!accepte) return setOublis((nombre) => nombre + 1);
    setEtape('conducteur');
  };
  const { error } = reservation;
  const indisponible = [error, devis.error].some(
    (e) => e instanceof ErreurApi && e.code === 'VEHICULE_INDISPONIBLE',
  );
  useEffect(() => {
    if (EST_WEB || etape === 'resume') return;
    const abonnement = BackHandler.addEventListener('hardwareBackPress', () => {
      setEtape('resume');
      return true;
    });
    return () => abonnement.remove();
  }, [etape]);
  const bouton =
    etape === 'resume' ? (
      <Bouton titre={t('commun.continuer')} onPress={avancer} desactive={!prix} />
    ) : (
      <Bouton
        titre={t('tunnel.reserver')}
        onPress={reserver}
        desactive={!pret || !prix}
        enCours={reservation.isPending}
      />
    );
  return (
    <Ecran
      titre={t('tunnel.titre')}
      retour={etape === 'conducteur' ? () => setEtape('resume') : page}
      largeur={1000}
      pied={
        mobile ? (
          <>
            <View style={{ flex: 1 }}>
              {prix && <Texte variante="fort">{formaterMontant(prix.montantTotal)}</Texte>}
              {prix && <Texte variante="petit">{nommerJours(prix.nbJours)}</Texte>}
            </View>
            {bouton}
          </>
        ) : undefined
      }
    >
      <Etapes actuelle={etape} />
      {/* En haut : sur mobile, le bas de la page est caché par la barre du prix. */}
      <BandeauErreur erreur={error ?? devis.error} />
      {indisponible && (
        <Bouton
          genre="secondaire"
          titre={t('tunnel.autres')}
          onPress={() => router.dismissTo('/recherche')}
        />
      )}
      <DeuxColonnes
        principale={
          etape === 'resume' ? (
            <>
              <Carte>
                <View style={{ flexDirection: 'row', gap: espaces.m }}>
                  <Photo
                    adresse={fiche.photos[0]?.miniature ?? null}
                    style={{ width: 96, height: 72, borderRadius: 10 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Texte variante="fort">
                      {`${fiche.marque} ${fiche.modele} ${fiche.annee}`}
                    </Texte>
                    <Texte variante="petit">{lieu}</Texte>
                  </View>
                </View>
                <Texte variante="petit">{t('tunnel.lieuExact')}</Texte>
                <PeriodeVehicule vehiculeId={fiche.id} periode={periode} regles={regles} />
              </Carte>
              {prix && (
                <Carte titre={t('prix.annulation')}>
                  <Politique politique={prix.politiqueAnnulation} />
                  <AMontrer demande={oublis}>
                    <Case
                      libelle={t('tunnel.accepter')}
                      cochee={accepte}
                      onChange={(valeur) => {
                        setAccepte(valeur);
                        setOublis(0);
                      }}
                      erreur={oublis > 0 ? t('tunnel.accepterErreur') : undefined}
                    />
                  </AMontrer>
                </Carte>
              )}
            </>
          ) : (
            <Conducteur moi={moi} />
          )
        }
        laterale={
          <Carte titre={t('prix.titre')}>
            {prix ? (
              <Prix montants={prix} />
            ) : (
              !devis.error && <Squelette hauteurs={[24, 24, 40]} />
            )}
            {etape === 'conducteur' && <Bandeau ton="attention">{t('tunnel.blocage')}</Bandeau>}
            {!mobile && bouton}
          </Carte>
        }
      />
    </Ecran>
  );
}

function Conducteur({ moi }: { moi: ReponseMoi }) {
  const { t } = useTranslation();
  const pret = estConducteurPret(moi);
  const [modifier, setModifier] = useState(false);
  return (
    <Carte titre={t('tunnel.conducteur')}>
      <Texte variante="fort">{`${moi.prenom} ${moi.nom}`}</Texte>
      {pret && <Bandeau ton="succes">{t('tunnel.conducteurPret')}</Bandeau>}
      {modifier || !pret ? (
        <>
          {!pret && <Bandeau ton="attention">{t('tunnel.conducteurManque')}</Bandeau>}
          <DatesConducteur moi={moi} />
          <PermisConducteur depose={moi.photoPermisDeposee} />
        </>
      ) : (
        <>
          <Texte>{t('tunnel.naissance', { date: depuisIso(moi.dateNaissance) })}</Texte>
          <Texte>{t('tunnel.permis', { date: depuisIso(moi.datePermis) })}</Texte>
          <Bouton genre="lien" titre={t('conducteur.modifier')} onPress={() => setModifier(true)} />
        </>
      )}
    </Carte>
  );
}
