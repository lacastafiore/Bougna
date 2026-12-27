import { NOTE_MAX } from '@bougna/shared';
import { CIBLE_TACTILE, couleurs, espaces } from '@bougna/ui';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { formaterNote } from '@/outils/note';
import { ETOILE } from './Icone';
import { Texte } from './Texte';

const NOTES = Array.from({ length: NOTE_MAX }, (_, i) => i + 1);

function Etoile({ pleine, taille }: { pleine: boolean; taille: number }) {
  const couleur = pleine ? couleurs.ambre500 : couleurs.encre300;
  return (
    <Svg width={taille} height={taille} viewBox="0 0 24 24" aria-hidden>
      <Path
        d={ETOILE}
        fill={pleine ? couleur : 'none'}
        stroke={couleur}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** Note donnée par une personne, avec ce qu'elle juge. */
export function LigneNote({ libelle, note }: { libelle: string; note: number }) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={`${libelle} : ${t('avis.surCinq', { note })}`}
      style={styles.ligne}
    >
      <Texte style={{ flex: 1 }}>{libelle}</Texte>
      <View style={styles.etoiles}>
        {NOTES.map((n) => (
          <Etoile key={n} pleine={n <= note} taille={18} />
        ))}
      </View>
    </View>
  );
}

/** Moyenne et nombre d'avis : « ★ 4,5 · 12 avis ». */
export function Moyenne({ note, nbAvis }: { note: number; nbAvis: number }) {
  const { t } = useTranslation();
  const valeur = formaterNote(note);
  const nombre = t('avis.nombre', { count: nbAvis });
  return (
    <View
      accessible
      accessibilityLabel={`${t('avis.surCinq', { note: valeur })}, ${nombre}`}
      style={styles.moyenne}
    >
      <Etoile pleine taille={16} />
      <Texte variante="petit" couleur="encre900">
        {`${valeur} · ${nombre}`}
      </Texte>
    </View>
  );
}

/** Choix d'une note de 1 à 5. */
export function ChoixNote({
  libelle,
  valeur,
  onChange,
  erreur,
}: {
  libelle: string;
  valeur: number | undefined;
  onChange: (note: number) => void;
  erreur?: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: espaces.xs }}>
      <Texte variante="etiquette">{libelle}</Texte>
      <View accessibilityRole="radiogroup" accessibilityLabel={libelle} style={styles.choix}>
        {NOTES.map((note) => (
          <Pressable
            key={note}
            accessibilityRole="radio"
            accessibilityState={{ checked: note === valeur }}
            aria-checked={note === valeur}
            accessibilityLabel={t('avis.surCinq', { note })}
            onPress={() => onChange(note)}
            style={({ pressed }) => [styles.cible, pressed && { opacity: 0.6 }]}
          >
            <Etoile pleine={valeur !== undefined && note <= valeur} taille={34} />
          </Pressable>
        ))}
        {valeur !== undefined && (
          <Texte variante="petit">{t(`avis.niveaux.n${valeur as 1 | 2 | 3 | 4 | 5}`)}</Texte>
        )}
      </View>
      {erreur !== undefined && (
        <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
          {erreur}
        </Texte>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espaces.s },
  etoiles: { flexDirection: 'row', gap: 2 },
  moyenne: { flexDirection: 'row', alignItems: 'center', gap: espaces.xs },
  choix: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  cible: {
    width: CIBLE_TACTILE,
    height: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
