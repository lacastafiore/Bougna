import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { simplifier } from '@/outils/texte';
import { Champ } from './Champ';
import { Feuille } from './Feuille';
import { Icone } from './Icone';
import { Texte } from './Texte';

interface Option {
  valeur: string;
  libelle: string;
}

interface Textes {
  /** Titre de la feuille. */
  titre: string;
  /** Affiché dans le champ tant que rien n'est choisi. */
  choisir: string;
  chercher: string;
  aucun: string;
}

/** Champ qui ouvre une longue liste, avec une recherche sans accents. */
export function ListeDeroulante({
  libelle,
  textes,
  options,
  valeur,
  sansChoix,
  erreur,
  fige = false,
  pied,
  onChange,
}: {
  libelle: string;
  textes: Textes;
  options: Option[];
  valeur: string | undefined;
  /** Choix facultatif : nom de la ligne qui l'efface. */
  sansChoix?: string;
  erreur?: string;
  fige?: boolean;
  /** Sous la liste. */
  pied?: ReactNode;
  onChange: (valeur: string | undefined) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const choisie = options.find((option) => option.valeur === valeur)?.libelle;
  const affiche = choisie ?? textes.choisir;
  return (
    <View style={{ gap: 6 }}>
      <Texte variante="etiquette">{libelle}</Texte>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[libelle, affiche, erreur].filter(Boolean).join('. ')}
        accessibilityState={{ disabled: fige, expanded: ouvert }}
        disabled={fige}
        onPress={() => setOuvert(true)}
        style={({ pressed }) => [
          styles.cadre,
          erreur !== undefined && { borderColor: couleurs.rouge500 },
          (fige || pressed) && { backgroundColor: couleurs.papier },
        ]}
      >
        <Texte
          couleur={choisie ? (fige ? 'encre500' : 'encre900') : 'encre300'}
          numberOfLines={1}
          style={styles.valeur}
        >
          {affiche}
        </Texte>
        {!fige && (
          <View style={styles.fleche}>
            <Icone nom="suite" taille={18} couleur={couleurs.encre500} />
          </View>
        )}
      </Pressable>
      {erreur !== undefined && (
        <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
          {erreur}
        </Texte>
      )}
      {ouvert && (
        <Liste
          textes={textes}
          options={options}
          valeur={valeur}
          sansChoix={sansChoix}
          pied={pied}
          onFermer={() => setOuvert(false)}
          onChoisir={(choix) => {
            onChange(choix);
            setOuvert(false);
          }}
        />
      )}
    </View>
  );
}

function Liste({
  textes,
  options,
  valeur,
  sansChoix,
  pied,
  onChoisir,
  onFermer,
}: {
  textes: Textes;
  options: Option[];
  valeur: string | undefined;
  sansChoix?: string;
  pied?: ReactNode;
  onChoisir: (valeur: string | undefined) => void;
  onFermer: () => void;
}) {
  const [texte, setTexte] = useState('');
  const cherche = simplifier(texte.trim());
  const trouvees = options.filter(({ libelle }) => simplifier(libelle).includes(cherche));
  const effacer = sansChoix !== undefined && cherche === '';
  return (
    <Feuille titre={textes.titre} onFermer={onFermer}>
      <Champ
        libelle={textes.chercher}
        value={texte}
        onChangeText={setTexte}
        autoCorrect={false}
        autoComplete="off"
      />
      <View>
        {effacer && (
          <Ligne
            nom={sansChoix}
            choisie={valeur === undefined}
            onPress={() => onChoisir(undefined)}
          />
        )}
        {trouvees.map((option) => (
          <Ligne
            key={option.valeur}
            nom={option.libelle}
            choisie={option.valeur === valeur}
            onPress={() => onChoisir(option.valeur)}
          />
        ))}
      </View>
      {trouvees.length === 0 && <Texte>{textes.aucun}</Texte>}
      {pied}
    </Feuille>
  );
}

function Ligne({ nom, choisie, onPress }: { nom: string; choisie: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: choisie }}
      onPress={onPress}
      style={({ pressed }) => [styles.ligne, pressed && { backgroundColor: couleurs.bleu50 }]}
    >
      <Texte variante={choisie ? 'fort' : 'corps'} style={{ flex: 1 }}>
        {nom}
      </Texte>
      {choisie && <Icone nom="coche" taille={20} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cadre: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingHorizontal: espaces.m,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.carte,
  },
  valeur: { flex: 1, fontSize: 16 },
  fleche: { transform: [{ rotate: '90deg' }] },
  ligne: {
    minHeight: CIBLE_TACTILE,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: couleurs.trait,
  },
});
