import { MotifIndisponibilite, type ReponseCalendrier } from '@bougna/shared';
import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAnnonces, useBloquer, useCalendrier, useDebloquer, useLoueurAJour } from '@/api/loueur';
import { useSession } from '@/api/session';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { EnTeteMois, GrilleMois } from '@/composants/Mois';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import {
  choisirJour,
  estLibre,
  type JoursChoisis,
  lireJour,
  versJours,
  versPlage,
} from '@/outils/calendrier';
import { formaterJourComplet, jourLocal } from '@/outils/dates';
import { annoncer } from '@/outils/memoire';

/** Assez pour un loueur du MVP : l'API renvoie 50 annonces au plus par page. */
const NB_VEHICULES = 50;

/** LOU-03 : disponibilités de chaque véhicule. */
export default function PageCalendrier() {
  const { t } = useTranslation();
  const router = useRouter();
  // « annonce » : page d'où vient le loueur. Un iPhone n'a pas de touche de retour.
  const { vehicule: demande, annonce } = useLocalSearchParams<{
    vehicule?: string;
    annonce?: string;
  }>();
  const { statut, espace } = useSession();
  const actif = statut === 'connecte' && espace === 'loueur';
  useLoueurAJour();
  const requete = useAnnonces(actif, NB_VEHICULES);
  if (!actif) return <Redirect href="/" />;
  const annonces = requete.data?.pages.flatMap(({ data }) => data);
  const choisie = annonces?.find(({ id }) => id === demande) ?? annonces?.[0];
  return (
    <Ecran
      titre={t('calendrier.titre')}
      largeur={1000}
      retour={
        annonce
          ? () => {
              // Le calendrier reste ouvert : revenu par l'onglet, il n'a plus de retour.
              router.setParams({ annonce: undefined });
              router.navigate(
                { pathname: '/annonces/[id]', params: { id: annonce } },
                { withAnchor: true },
              );
            }
          : undefined
      }
    >
      {annonces ? (
        choisie ? (
          <>
            <Puces
              defilant
              titre={t('calendrier.vehicule')}
              options={annonces.map(({ id, marque, modele }) => ({
                valeur: id,
                libelle: `${marque} ${modele}`,
              }))}
              valeur={choisie.id}
              onChange={(vehicule) => router.setParams({ vehicule })}
            />
            <CalendrierVehicule
              key={choisie.id}
              vehiculeId={choisie.id}
              nom={`${choisie.marque} ${choisie.modele} ${choisie.annee}`}
            />
          </>
        ) : (
          <EtatVide
            icone="calendrier"
            titre={t('calendrier.vide')}
            texte={t('calendrier.videTexte')}
          >
            <Bouton
              icone="plus"
              titre={t('annonces.nouvelle')}
              onPress={() => router.navigate('/annonces/nouvelle')}
            />
          </EtatVide>
        )
      ) : requete.error ? (
        <EtatErreur erreur={requete.error} reessayer={() => void requete.refetch()} />
      ) : (
        <Squelette hauteurs={[40, 320]} />
      )}
    </Ecran>
  );
}

function CalendrierVehicule({ vehiculeId, nom }: { vehiculeId: string; nom: string }) {
  const { t } = useTranslation();
  const aujourdhui = jourLocal(new Date());
  const [mois, setMois] = useState(aujourdhui.slice(0, 7));
  const [jours, setJours] = useState<JoursChoisis | null>(null);
  const { data, error, refetch } = useCalendrier(vehiculeId, mois);
  return (
    <DeuxColonnes
      principale={
        <Carte titre={nom}>
          <EnTeteMois
            mois={mois}
            premier={aujourdhui.slice(0, 7)}
            onChanger={(nouveau) => {
              setMois(nouveau);
              // Un jour libre reste choisi : la période peut finir le mois suivant.
              if (!jours || !data || !estLibre(jours.premier, data, aujourdhui)) setJours(null);
            }}
          />
          {data ? (
            <>
              <BandeauErreur erreur={error} />
              <GrilleMois
                mois={mois}
                rendre={(jour) => (
                  <Jour
                    jour={jour}
                    aujourdhui={aujourdhui}
                    calendrier={data}
                    choisi={jours !== null && jours.premier <= jour && jour <= jours.dernier}
                    onPress={() => setJours(choisirJour(jours, jour, data, aujourdhui))}
                  />
                )}
              />
              <View style={styles.legende}>
                {(['libre', 'reserve', 'bloque'] as const).map((etat) => (
                  <View key={etat} style={styles.repere}>
                    <View style={[styles.pastille, styles[etat]]} />
                    <Texte variante="petit">{t(`calendrier.${etat}`)}</Texte>
                  </View>
                ))}
              </View>
            </>
          ) : error ? (
            <EtatErreur erreur={error} reessayer={() => void refetch()} />
          ) : (
            <Squelette hauteurs={[280]} />
          )}
        </Carte>
      }
      laterale={
        data && (
          <Carte>
            {jours ? (
              <Panneau
                key={`${jours.premier}${jours.dernier}`}
                vehiculeId={vehiculeId}
                jours={jours}
                aujourdhui={aujourdhui}
                calendrier={data}
                onFait={() => setJours(null)}
              />
            ) : (
              <Texte>{t('calendrier.aide')}</Texte>
            )}
          </Carte>
        )
      }
    />
  );
}

function Jour({
  jour,
  aujourdhui,
  calendrier,
  choisi,
  onPress,
}: {
  jour: string;
  aujourdhui: string;
  calendrier: ReponseCalendrier;
  choisi: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { reservations, blocages } = lireJour(jour, calendrier, aujourdhui);
  const passe = jour < aujourdhui;
  const etat = reservations.length > 0 ? 'reserve' : blocages.length > 0 ? 'bloque' : 'libre';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        formaterJourComplet(jour),
        t(`calendrier.${etat}`),
        passe && t('calendrier.passe'),
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ selected: choisi }}
      aria-pressed={choisi}
      onPress={onPress}
      style={({ pressed }) => [
        styles.jour,
        styles[etat],
        passe && { opacity: 0.45 },
        choisi && styles.choisi,
        pressed && { opacity: 0.6 },
      ]}
    >
      <Texte
        variante={choisi ? 'fort' : 'corps'}
        couleur={etat === 'reserve' ? 'bleu700' : etat === 'bloque' ? 'encre500' : 'encre900'}
        style={etat === 'bloque' && { textDecorationLine: 'line-through' }}
      >
        {Number(jour.slice(8))}
      </Texte>
    </Pressable>
  );
}

/** Ce qui occupe les jours choisis, et ce que le loueur peut en faire. */
function Panneau({
  vehiculeId,
  jours,
  aujourdhui,
  calendrier,
  onFait,
}: {
  vehiculeId: string;
  jours: JoursChoisis;
  aujourdhui: string;
  calendrier: ReponseCalendrier;
  onFait: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const [motif, setMotif] = useState<MotifIndisponibilite>(MotifIndisponibilite.BLOCAGE_LOUEUR);
  const blocage = useBloquer(vehiculeId);
  const deblocage = useDebloquer(vehiculeId);
  const nommer = ({ premier, dernier }: JoursChoisis) =>
    premier === dernier
      ? formaterJourComplet(premier)
      : t('calendrier.plusieurs', {
          debut: formaterJourComplet(premier),
          fin: formaterJourComplet(dernier),
        });
  // Une plage ne contient que des jours libres : seul un jour isolé peut être occupé.
  const { reservations, blocages } = lireJour(jours.premier, calendrier, aujourdhui);
  const libre = reservations.length === 0 && blocages.length === 0;
  const passe = jours.dernier < aujourdhui;
  return (
    <>
      <Texte variante="sousTitre" style={styles.titre}>
        {nommer(jours)}
      </Texte>
      {reservations.map(({ id, reference, statut }) =>
        statut === 'EN_ATTENTE_PAIEMENT' ? (
          <Texte key={id}>{t('calendrier.paiement')}</Texte>
        ) : (
          <Bouton
            key={id}
            genre="secondaire"
            titre={t('calendrier.voir', { reference })}
            onPress={() =>
              router.navigate(
                { pathname: '/reservations/[id]', params: { id } },
                { withAnchor: true },
              )
            }
          />
        ),
      )}
      {reservations.length > 0 && !passe && <Texte>{t('calendrier.jourReserve')}</Texte>}
      {blocages.map((b) => (
        <View key={b.id} style={{ gap: espaces.s }}>
          <Texte>{`${t(`calendrier.motifs.${b.motif}`)} · ${nommer(versJours(b))}`}</Texte>
          {!passe && (
            <Bouton
              genre="secondaire"
              titre={t('calendrier.debloquer')}
              enCours={deblocage.isPending}
              onPress={() =>
                deblocage.mutate(b.id, {
                  onSuccess: () => {
                    annoncer(t('calendrier.debloquee'));
                    onFait();
                  },
                })
              }
            />
          )}
        </View>
      ))}
      {libre &&
        (passe ? (
          <Texte>{t('calendrier.jourPasse')}</Texte>
        ) : (
          <>
            <Puces
              titre={t('calendrier.motif')}
              options={Object.values(MotifIndisponibilite).map((valeur) => ({
                valeur,
                libelle: t(`calendrier.motifs.${valeur}`),
              }))}
              valeur={motif}
              onChange={(valeur) => valeur && setMotif(valeur)}
            />
            <Bouton
              titre={t('calendrier.bloquer')}
              enCours={blocage.isPending}
              onPress={() =>
                blocage.mutate(
                  { ...versPlage(jours), motif },
                  {
                    onSuccess: () => {
                      annoncer(t('calendrier.bloquee'));
                      onFait();
                    },
                  },
                )
              }
            />
            <Texte variante="petit">{t('calendrier.aide')}</Texte>
          </>
        ))}
      <BandeauErreur erreur={blocage.error ?? deblocage.error} />
    </>
  );
}

const styles = StyleSheet.create({
  jour: {
    height: CIBLE_TACTILE,
    margin: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  libre: { backgroundColor: couleurs.vert50 },
  reserve: { backgroundColor: couleurs.bleu100 },
  bloque: { backgroundColor: couleurs.trait },
  choisi: { borderColor: couleurs.encre900 },
  legende: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.l },
  repere: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
  pastille: { width: 16, height: 16, borderRadius: rayons.pastille },
  titre: { textTransform: 'none' },
});
