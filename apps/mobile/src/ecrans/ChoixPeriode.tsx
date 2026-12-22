import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useOccupations } from '@/api/location';
import { Bandeau } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Feuille } from '@/composants/Feuille';
import { EnTeteMois, GrilleMois } from '@/composants/Mois';
import { Texte } from '@/composants/Texte';
import {
  formaterHeure,
  formaterInstant,
  formaterJour,
  formaterJourComplet,
  heureLocale,
  jourLocal,
} from '@/outils/dates';
import { expliquerPeriode, nommerJours } from '@/outils/messages';
import {
  controlerPeriode,
  creerPeriode,
  estJourOccupe,
  type Periode,
  type ReglesPeriode,
  trancheEntamee,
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
  const entamee = choix && motifs.length === 0 ? trancheEntamee(choix) : null;
  return (
    <Feuille
      titre={t('periode.titre')}
      onFermer={onFermer}
      pied={
        <>
          {motifs.length > 0 && <Bandeau ton="erreur">{expliquerPeriode(motifs, regles)}</Bandeau>}
          {entamee && (
            <Bandeau
              ton="attention"
              titre={t('periode.factures', {
                heures: entamee.heures,
                jours: nommerJours(entamee.nbJours),
              })}
            >
              {t('periode.trancheEntamee', {
                retour: formaterInstant(entamee.retourPlein),
                jours: nommerJours(entamee.joursPleins),
              })}
            </Bandeau>
          )}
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
      <EnTeteMois mois={mois} premier={aujourdhui.slice(0, 7)} onChanger={setMois} />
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
    <GrilleMois
      mois={mois}
      rendre={(jour) => {
        const occupe = estJourOccupe(jour, occupations);
        const inactif = occupe || jour < aujourdhui;
        const borne = jour === debut || jour === fin;
        const entre = fin !== null && jour > debut && jour < fin;
        const nom = formaterJourComplet(jour);
        return (
          <Pressable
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
      }}
    />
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
  jour: {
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
