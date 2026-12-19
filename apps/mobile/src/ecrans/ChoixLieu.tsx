import { CIBLE_TACTILE, couleurs, espaces } from '@bougna/ui';
import type { ReponseReferentiels } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Bandeau } from '@/composants/Bandeau';
import { Champ } from '@/composants/Champ';
import { Feuille } from '@/composants/Feuille';
import { Icone, type NomIcone } from '@/composants/Icone';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { type Lieu, rayonsProposes } from '@/outils/criteres';
import { localiser } from '@/outils/position';

/** Sans accent ni majuscule : « Libreville » se trouve aussi en tapant « LIBRE ». */
const simplifier = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** US-CLI-01 : une ville, un quartier, ou les environs de l'appareil. */
export function ChoixLieu({
  lieu,
  villes,
  rayonParDefaut,
  onChoisir,
  onFermer,
}: {
  lieu: Lieu;
  villes: ReponseReferentiels['villes'];
  rayonParDefaut: number;
  onChoisir: (lieu: Lieu) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [texte, setTexte] = useState('');
  const choisir = (choix: Lieu) => {
    onChoisir(choix);
    onFermer();
  };
  const localisation = useMutation({ mutationFn: localiser });
  // Suite donnée à l'appel, et non à la mutation : feuille fermée, elle est oubliée.
  const autourDeMoi = () =>
    localisation.mutate(undefined, {
      onSuccess: (position) => {
        if (typeof position === 'string') return;
        const rayon = lieu.type === 'position' ? lieu.rayon : rayonParDefaut;
        choisir({ type: 'position', ...position, rayon });
      },
    });
  const echec = typeof localisation.data === 'string' ? localisation.data : null;

  const cherche = simplifier(texte.trim());
  const trouvees = villes.flatMap(({ id, nom, zones }) => {
    const entiere = simplifier(nom).includes(cherche);
    const quartiers = entiere ? zones : zones.filter((z) => simplifier(z.nom).includes(cherche));
    return entiere || quartiers.length > 0 ? [{ id, nom, quartiers }] : [];
  });
  const estChoisi = (villeId: string, zoneId?: string) =>
    lieu.type === 'ville' && lieu.villeId === villeId && lieu.zoneId === zoneId;
  return (
    <Feuille titre={t('lieu.titre')} onFermer={onFermer}>
      <LigneLieu
        icone="cible"
        nom={t('lieu.autourDeMoi')}
        aide={t('lieu.autourDeMoiAide')}
        choisi={lieu.type === 'position'}
        enCours={localisation.isPending}
        onPress={autourDeMoi}
      />
      {echec && <Bandeau ton="attente">{t(`lieu.${echec}`)}</Bandeau>}
      {lieu.type === 'position' && (
        <Puces
          titre={t('lieu.rayon')}
          options={rayonsProposes(rayonParDefaut).map((rayon) => ({
            valeur: rayon,
            libelle: t('lieu.rayonKm', { rayon }),
          }))}
          valeur={lieu.rayon}
          onChange={(rayon) => rayon !== undefined && choisir({ ...lieu, rayon })}
        />
      )}
      <Champ
        libelle={t('lieu.chercher')}
        value={texte}
        onChangeText={setTexte}
        autoCorrect={false}
        autoComplete="off"
      />
      {trouvees.length === 0 && <Texte>{t('lieu.aucun')}</Texte>}
      {trouvees.map(({ id, nom, quartiers }) => (
        <View key={id}>
          <LigneLieu
            icone="lieu"
            nom={nom}
            aide={t('lieu.touteLaVille')}
            choisi={estChoisi(id)}
            onPress={() => choisir({ type: 'ville', villeId: id })}
          />
          {quartiers.map((quartier) => (
            <LigneLieu
              key={quartier.id}
              nom={quartier.nom}
              choisi={estChoisi(id, quartier.id)}
              onPress={() => choisir({ type: 'ville', villeId: id, zoneId: quartier.id })}
            />
          ))}
        </View>
      ))}
    </Feuille>
  );
}

function LigneLieu({
  icone,
  nom,
  aide,
  choisi,
  enCours = false,
  onPress,
}: {
  icone?: NomIcone;
  nom: string;
  aide?: string;
  choisi: boolean;
  enCours?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: choisi, busy: enCours, disabled: enCours }}
      disabled={enCours}
      onPress={onPress}
      style={({ pressed }) => [styles.ligne, pressed && { backgroundColor: couleurs.bleu50 }]}
    >
      <View style={styles.icone}>
        {enCours ? <ActivityIndicator color={couleurs.bleu600} /> : icone && <Icone nom={icone} />}
      </View>
      <View style={{ flex: 1 }}>
        <Texte variante={icone ? 'fort' : 'corps'}>{nom}</Texte>
        {aide !== undefined && <Texte variante="petit">{aide}</Texte>}
      </View>
      {choisi && <Icone nom="coche" taille={20} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ligne: {
    minHeight: CIBLE_TACTILE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    paddingVertical: espaces.xs,
  },
  icone: { width: 24, alignItems: 'center' },
});
