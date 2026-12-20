import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useReferentiels } from '@/api/location';
import { Champ } from '@/composants/Champ';
import { Feuille } from '@/composants/Feuille';
import { Icone } from '@/composants/Icone';
import { Texte } from '@/composants/Texte';
import { simplifier } from '@/outils/texte';
import { Contact } from './Contact';

/** Liste déroulante des marques, tenue à jour par l'administrateur de Bougna. */
export function ChoixMarque({
  valeur,
  erreur,
  fige,
  onChange,
}: {
  valeur: string;
  erreur?: string;
  fige: boolean;
  onChange: (marque: string) => void;
}) {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const libelle = t('formulaireAnnonce.marque');
  return (
    <View style={{ gap: 6 }}>
      <Texte variante="etiquette">{libelle}</Texte>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[libelle, valeur || t('marque.choisir'), erreur]
          .filter(Boolean)
          .join('. ')}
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
          couleur={valeur ? (fige ? 'encre500' : 'encre900') : 'encre300'}
          numberOfLines={1}
          style={styles.valeur}
        >
          {valeur || t('marque.choisir')}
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
        <ListeMarques
          valeur={valeur}
          onFermer={() => setOuvert(false)}
          onChoisir={(marque) => {
            onChange(marque);
            setOuvert(false);
          }}
        />
      )}
    </View>
  );
}

function ListeMarques({
  valeur,
  onChoisir,
  onFermer,
}: {
  valeur: string;
  onChoisir: (marque: string) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [texte, setTexte] = useState('');
  const marques = useReferentiels().data?.marques ?? [];
  const cherche = simplifier(texte.trim());
  const trouvees = marques.filter(({ nom }) => simplifier(nom).includes(cherche));
  return (
    <Feuille titre={t('marque.titre')} onFermer={onFermer}>
      <Champ
        libelle={t('marque.chercher')}
        value={texte}
        onChangeText={setTexte}
        autoCorrect={false}
        autoComplete="off"
      />
      <View>
        {trouvees.map(({ id, nom }) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: nom === valeur }}
            onPress={() => onChoisir(nom)}
            style={({ pressed }) => [styles.ligne, pressed && { backgroundColor: couleurs.bleu50 }]}
          >
            <Texte variante={nom === valeur ? 'fort' : 'corps'} style={{ flex: 1 }}>
              {nom}
            </Texte>
            {nom === valeur && <Icone nom="coche" taille={20} />}
          </Pressable>
        ))}
      </View>
      <Texte variante="petit">{t(trouvees.length > 0 ? 'marque.absente' : 'marque.aucune')}</Texte>
      <Contact />
    </Feuille>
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
