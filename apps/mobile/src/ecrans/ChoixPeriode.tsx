import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useOccupations } from '@/api/location';
import { Bandeau } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { BoutonIcone } from '@/composants/BoutonIcone';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import {
  decalerMois,
  formaterHeure,
  formaterJour,
  formaterJourComplet,
  formaterMois,
  heureLocale,
  jourLocal,
  semainesDuMois,
} from '@/outils/dates';
import { expliquerPeriode } from '@/outils/messages';
import {
  controlerPeriode,
  creerPeriode,
  estJourOccupe,
  type Periode,
  type ReglesPeriode,
} from '@/outils/periode';

const HEURES = Array.from({ length: 24 }, (_, heure) => heure);

/** US-CLI-01 : jours et heures de départ et de retour (RG-03). */
export function ChoixPeriode({
  periode,
  regles,
  vehiculeId,
  onChoisir,
  onFermer,
}: {
  periode: Periode;
  regles: ReglesPeriode;
  /** Barre les jours déjà pris de ce véhicule. */
  vehiculeId?: string;
  onChoisir: (periode: Periode) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [maintenant] = useState(() => new Date());
  const aujourdhui = jourLocal(maintenant);
  const [debut, setDebut] = useState(jourLocal(periode.debut));
  const [fin, setFin] = useState<string | null>(jourLocal(periode.fin));
  const [heureDebut, setHeureDebut] = useState(heureLocale(periode.debut));
  const [heureFin, setHeureFin] = useState(heureLocale(periode.fin));
  const [mois, setMois] = useState(() => (debut > aujourdhui ? debut : aujourdhui).slice(0, 7));

  const choisirJour = (jour: string) => {
    if (fin !== null || jour < debut) {
      setDebut(jour);
      setFin(null);
    } else {
      setFin(jour);
    }
  };
  const choix = fin === null ? null : creerPeriode([debut, heureDebut], [fin, heureFin]);
  const motifs = choix ? controlerPeriode(choix, maintenant, regles) : [];
  return (
    <Feuille
      titre={t('periode.titre')}
      onFermer={onFermer}
      pied={
        <>
          {motifs.length > 0 && <Bandeau ton="erreur">{expliquerPeriode(motifs, regles)}</Bandeau>}
          <Bouton
            titre={t('commun.valider')}
            desactive={choix === null || motifs.length > 0}
            onPress={() => {
              if (!choix) return;
              onChoisir(choix);
              onFermer();
            }}
          />
        </>
      }
    >
      <View style={styles.entete}>
        <BoutonIcone
          icone="retour"
          libelle={t('periode.moisPrecedent')}
          desactive={mois <= aujourdhui.slice(0, 7)}
          onPress={() => setMois(decalerMois(mois, -1))}
        />
        <Texte variante="fort" style={styles.mois} accessibilityLiveRegion="polite">
          {formaterMois(mois)}
        </Texte>
        <BoutonIcone
          icone="suite"
          libelle={t('periode.moisSuivant')}
          onPress={() => setMois(decalerMois(mois, 1))}
        />
      </View>
      <Mois
        mois={mois}
        aujourdhui={aujourdhui}
        debut={debut}
        fin={fin}
        vehiculeId={vehiculeId}
        onChoisir={choisirJour}
      />
      <Texte variante="petit">
        {[
          fin === null && t('periode.choisirFin'),
          vehiculeId !== undefined && t('periode.legende'),
          t('periode.fuseau'),
        ]
          .filter(Boolean)
          .join(' ')}
      </Texte>
      <ChoixHeure
        titre={t('periode.heureDepart')}
        jour={debut}
        heure={heureDebut}
        onChoisir={setHeureDebut}
      />
      <ChoixHeure
        titre={t('periode.heureRetour')}
        jour={fin}
        heure={heureFin}
        onChoisir={setHeureFin}
      />
    </Feuille>
  );
}

function Mois({
  mois,
  aujourdhui,
  debut,
  fin,
  vehiculeId,
  onChoisir,
}: {
  mois: string;
  aujourdhui: string;
  debut: string;
  fin: string | null;
  vehiculeId?: string;
  onChoisir: (jour: string) => void;
}) {
  const { t } = useTranslation();
  const { data: occupations = [] } = useOccupations(vehiculeId, mois);
  return (
    <View>
      <View style={styles.semaine} aria-hidden importantForAccessibility="no-hide-descendants">
        {t('periode.joursSemaine')
          .split(' ')
          .map((lettre, i) => (
            <Texte key={i} variante="petit" style={styles.lettre}>
              {lettre}
            </Texte>
          ))}
      </View>
      {semainesDuMois(mois).map((semaine, i) => (
        <View key={i} style={styles.semaine}>
          {semaine.map((jour, j) => {
            if (!jour) return <View key={j} style={styles.jour} />;
            const occupe = estJourOccupe(jour, occupations);
            const inactif = occupe || jour < aujourdhui;
            const borne = jour === debut || jour === fin;
            const entre = fin !== null && jour > debut && jour < fin;
            const nom = formaterJourComplet(jour);
            return (
              <Pressable
                key={j}
                accessibilityRole="button"
                accessibilityLabel={occupe ? `${nom}, ${t('periode.occupe')}` : nom}
                accessibilityState={{ selected: borne || entre, disabled: inactif }}
                aria-pressed={borne || entre}
                disabled={inactif}
                onPress={() => onChoisir(jour)}
                style={({ pressed }) => [
                  styles.jour,
                  entre && styles.entre,
                  borne && styles.borne,
                  pressed && { opacity: 0.6 },
                ]}
              >
                <Texte
                  variante={borne ? 'fort' : 'corps'}
                  couleur={borne ? 'carte' : inactif ? 'encre300' : 'encre900'}
                  style={occupe && { textDecorationLine: 'line-through' }}
                >
                  {Number(jour.slice(8))}
                </Texte>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Heure affichée ; la toucher ouvre la grille des heures rondes. */
function ChoixHeure({
  titre,
  jour,
  heure,
  onChoisir,
}: {
  titre: string;
  jour: string | null;
  heure: number;
  onChoisir: (heure: number) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const valeur = formaterHeure(heure);
  return (
    <View style={styles.heures}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${titre} : ${valeur}`}
        accessibilityState={{ expanded: ouvert }}
        aria-expanded={ouvert}
        onPress={() => setOuvert(!ouvert)}
        style={styles.ligneHeure}
      >
        <View style={{ flex: 1 }}>
          <Texte variante="petit">{titre}</Texte>
          <Texte variante="fort">{jour ? formaterJour(`${jour}T00:00:00Z`) : '—'}</Texte>
        </View>
        <Texte variante="sousTitre" accessibilityRole="none" couleur="bleu700">
          {valeur}
        </Texte>
      </Pressable>
      {ouvert && (
        <View style={styles.grille}>
          {HEURES.map((h) => {
            const active = h === heure;
            return (
              <Pressable
                key={h}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                aria-pressed={active}
                onPress={() => {
                  onChoisir(h);
                  setOuvert(false);
                }}
                style={[styles.heure, active && styles.borne]}
              >
                <Texte variante="petit" couleur={active ? 'carte' : 'encre900'}>
                  {formaterHeure(h)}
                </Texte>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center' },
  mois: { flex: 1, textAlign: 'center', textTransform: 'capitalize' },
  semaine: { flexDirection: 'row' },
  lettre: { flex: 1, textAlign: 'center', paddingBottom: espaces.xs },
  jour: {
    flex: 1,
    height: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entre: { backgroundColor: couleurs.bleu50 },
  borne: { backgroundColor: couleurs.bleu600, borderRadius: rayons.champ },
  heures: {
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.carte,
  },
  ligneHeure: { flexDirection: 'row', alignItems: 'center', padding: espaces.m },
  grille: { flexDirection: 'row', flexWrap: 'wrap', padding: espaces.xs },
  heure: {
    width: '16.66%',
    height: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
