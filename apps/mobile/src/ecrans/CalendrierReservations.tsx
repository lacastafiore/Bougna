import type { ReponseResumeReservation } from '@bougna/shared';
import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReservationsDuMois } from '@/api/location';
import { useConfig } from '@/api/requetes';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes } from '@/composants/Carte';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { EnTeteMois, GrilleMois } from '@/composants/Mois';
import { Texte } from '@/composants/Texte';
import { choisirJour, estLibre, type JoursChoisis, lireJour } from '@/outils/calendrier';
import { formaterInstant, formaterJourComplet, jourLocal } from '@/outils/dates';
import { expliquerPeriode } from '@/outils/messages';
import { controlerPeriode, periodeDesJours } from '@/outils/periode';
import { modifierRecherche } from '@/outils/recherche';
import { adresseReservation, type Moment, momentDe } from '@/outils/reservation';
import { CarteReservation } from './CarteReservation';

/** De la plus à la moins utile, quand un jour en compte plusieurs. */
const MOMENTS: Moment[] = ['en_cours', 'a_venir', 'passee'];

/** Locations du client, mois par mois ; ses jours libres lancent une recherche. */
export function CalendrierReservations() {
  const { t } = useTranslation();
  const router = useRouter();
  const aujourdhui = jourLocal(new Date());
  const [mois, setMois] = useState(aujourdhui.slice(0, 7));
  const [jours, setJours] = useState<JoursChoisis | null>(null);
  const { data, error, refetch } = useReservationsDuMois(mois);
  const calendrier = data && { reservations: data, blocages: [] };
  const toucher = (jour: string) => {
    if (!calendrier) return;
    const [premiere, ...autres] = lireJour(jour, calendrier, aujourdhui).reservations;
    if (premiere && autres.length === 0) router.navigate(adresseReservation(premiere));
    else setJours(choisirJour(jours, jour, calendrier, aujourdhui));
  };
  return (
    <DeuxColonnes
      principale={
        <Carte>
          <EnTeteMois
            mois={mois}
            onChanger={(nouveau) => {
              setMois(nouveau);
              // Un jour libre reste choisi : la période peut finir le mois suivant.
              if (!jours || !calendrier || !estLibre(jours.premier, calendrier, aujourdhui)) {
                setJours(null);
              }
            }}
          />
          {calendrier ? (
            <>
              <BandeauErreur erreur={error} />
              <GrilleMois
                mois={mois}
                rendre={(jour) => (
                  <Jour
                    jour={jour}
                    aujourdhui={aujourdhui}
                    reservations={lireJour(jour, calendrier, aujourdhui).reservations}
                    choisi={jours !== null && jours.premier <= jour && jour <= jours.dernier}
                    onPress={() => toucher(jour)}
                  />
                )}
              />
              <View style={styles.legende}>
                {MOMENTS.map((moment) => (
                  <View key={moment} style={styles.repere}>
                    <View style={[styles.pastille, styles[moment]]} />
                    <Texte variante="petit">{t(`reservations.moments.${moment}`)}</Texte>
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
        calendrier &&
        (jours ? (
          <Panneau
            jours={jours}
            aujourdhui={aujourdhui}
            reservations={lireJour(jours.premier, calendrier, aujourdhui).reservations}
          />
        ) : (
          <Carte>
            <Texte>{t('reservations.aideCalendrier')}</Texte>
          </Carte>
        ))
      }
    />
  );
}

function Jour({
  jour,
  aujourdhui,
  reservations,
  choisi,
  onPress,
}: {
  jour: string;
  aujourdhui: string;
  reservations: ReponseResumeReservation[];
  choisi: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const presents = reservations.map(({ statut }) => momentDe(statut));
  const moment = MOMENTS.find((m) => presents.includes(m));
  const eteint = moment === undefined && jour < aujourdhui;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        formaterJourComplet(jour),
        moment ? t(`reservations.moments.${moment}`) : t('reservations.jourLibre'),
        ...reservations.map(({ vehicule }) => `${vehicule.marque} ${vehicule.modele}`),
      ].join(', ')}
      accessibilityState={{ selected: choisi }}
      aria-pressed={choisi}
      onPress={onPress}
      style={({ pressed }) => [
        styles.jour,
        moment && styles[moment],
        jour === aujourdhui && styles.aujourdhui,
        choisi && styles.choisi,
        pressed && { opacity: 0.6 },
      ]}
    >
      <Texte
        variante={moment || choisi ? 'fort' : 'corps'}
        couleur={eteint ? 'encre300' : moment ? COULEURS[moment] : 'encre900'}
      >
        {Number(jour.slice(8))}
      </Texte>
    </Pressable>
  );
}

/** Jours libres : une recherche à ces dates. Plusieurs locations le même jour : leur liste. */
function Panneau({
  jours,
  aujourdhui,
  reservations,
}: {
  jours: JoursChoisis;
  aujourdhui: string;
  reservations: ReponseResumeReservation[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: regles, error, refetch } = useConfig();
  if (reservations.length > 0) {
    return (
      <>
        <Texte variante="fort">
          {t('reservations.plusieursCeJour', { jour: formaterJourComplet(jours.premier) })}
        </Texte>
        {reservations.map((r) => (
          <CarteReservation key={r.id} reservation={r} vertical={false} />
        ))}
      </>
    );
  }
  if (jours.dernier < aujourdhui) {
    return (
      <Carte>
        <Texte>{t('reservations.jourPasse')}</Texte>
      </Carte>
    );
  }
  if (!regles) {
    return error ? (
      <EtatErreur erreur={error} reessayer={() => void refetch()} />
    ) : (
      <Squelette hauteurs={[120]} />
    );
  }
  const maintenant = new Date();
  const periode = periodeDesJours(jours, maintenant, regles);
  const motifs = periode ? controlerPeriode(periode, maintenant, regles) : [];
  return (
    <Carte>
      {periode && motifs.length === 0 ? (
        <>
          <Texte>
            {t('reservations.datesProposees', {
              debut: formaterInstant(periode.debut),
              fin: formaterInstant(periode.fin),
            })}
          </Texte>
          <Bouton
            icone="recherche"
            titre={t('reservations.chercherDates')}
            onPress={() => {
              modifierRecherche({ periode, filtres: {} });
              router.navigate('/recherche');
            }}
          />
        </>
      ) : (
        <Bandeau ton="attente">
          {periode ? expliquerPeriode(motifs, regles) : t('reservations.tropTard')}
        </Bandeau>
      )}
    </Carte>
  );
}

const COULEURS = { en_cours: 'vert700', a_venir: 'bleu700', passee: 'encre500' } as const;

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
  en_cours: { backgroundColor: couleurs.vert50 },
  a_venir: { backgroundColor: couleurs.bleu100 },
  passee: { backgroundColor: couleurs.trait },
  aujourdhui: { borderColor: couleurs.encre300 },
  choisi: { borderColor: couleurs.encre900 },
  legende: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.l },
  repere: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
  pastille: { width: 16, height: 16, borderRadius: rayons.pastille },
});
