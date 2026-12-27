import { Boite, Carburant, TRIS_RECHERCHE, type ReponseReferentiels } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { Feuille } from '@/composants/Feuille';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import type { Filtres, Tri } from '@/outils/criteres';
import { formaterNote } from '@/outils/note';

const PLACES = [2, 4, 5, 7, 9];
const NOTES = [4, 4.5];
const lirePrix = (saisie: string) => (saisie === '' ? undefined : Number(saisie));
const garderChiffres = (saisie: string) => saisie.replace(/\D/g, '').slice(0, 7);

/** US-CLI-02. Appliqués d'un coup, pour ne pas relancer la recherche à chaque touche. */
export function ChoixFiltres({
  filtres,
  tri,
  categories,
  onAppliquer,
  onFermer,
}: {
  filtres: Filtres;
  tri: Tri;
  categories: ReponseReferentiels['categories'];
  onAppliquer: (choix: { filtres: Filtres; tri: Tri }) => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [choix, setChoix] = useState(filtres);
  const [ordre, setOrdre] = useState(tri);
  const modifier = (modif: Filtres) => setChoix({ ...choix, ...modif });
  const { prixMin, prixMax } = choix;
  const prixInvalide = prixMin !== undefined && prixMax !== undefined && prixMin > prixMax;
  return (
    <Feuille
      titre={t('catalogue.filtrer')}
      onFermer={onFermer}
      pied={
        <>
          <Bouton
            titre={t('catalogue.appliquer')}
            desactive={prixInvalide}
            onPress={() => {
              onAppliquer({ filtres: choix, tri: ordre });
              onFermer();
            }}
          />
          <Bouton genre="lien" titre={t('catalogue.reinitialiser')} onPress={() => setChoix({})} />
        </>
      }
    >
      <Puces
        titre={t('catalogue.trier')}
        options={TRIS_RECHERCHE.map((valeur) => ({
          valeur,
          libelle: t(`catalogue.tris.${valeur}`),
        }))}
        valeur={ordre}
        onChange={(valeur) => valeur && setOrdre(valeur)}
      />
      <Puces
        effacable
        titre={t('catalogue.categorie')}
        options={categories.map(({ id, libelle }) => ({ valeur: id, libelle }))}
        valeur={choix.categorieId}
        onChange={(categorieId) => modifier({ categorieId })}
      />
      <View style={{ gap: espaces.s }}>
        <Texte variante="etiquette">{t('catalogue.prixJour')}</Texte>
        <View style={{ flexDirection: 'row', gap: espaces.m }}>
          <View style={{ flex: 1 }}>
            <Champ
              libelle={t('catalogue.prixMin')}
              inputMode="numeric"
              value={prixMin === undefined ? '' : String(prixMin)}
              onChangeText={(v) => modifier({ prixMin: lirePrix(garderChiffres(v)) })}
              erreur={prixInvalide ? t('catalogue.prixInvalide') : undefined}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Champ
              libelle={t('catalogue.prixMax')}
              inputMode="numeric"
              value={prixMax === undefined ? '' : String(prixMax)}
              onChangeText={(v) => modifier({ prixMax: lirePrix(garderChiffres(v)) })}
            />
          </View>
        </View>
      </View>
      <Puces
        effacable
        titre={t('vehicule.boite')}
        options={Object.values(Boite).map((valeur) => ({
          valeur,
          libelle: t(`vehicule.boites.${valeur}`),
        }))}
        valeur={choix.boite}
        onChange={(boite) => modifier({ boite })}
      />
      <Puces
        effacable
        titre={t('vehicule.carburant')}
        options={Object.values(Carburant).map((valeur) => ({
          valeur,
          libelle: t(`vehicule.carburants.${valeur}`),
        }))}
        valeur={choix.carburant}
        onChange={(carburant) => modifier({ carburant })}
      />
      <Puces
        effacable
        titre={t('catalogue.places')}
        options={PLACES.map((valeur) => ({
          valeur,
          libelle: t('catalogue.placesMin', { nombre: valeur }),
        }))}
        valeur={choix.places}
        onChange={(places) => modifier({ places })}
      />
      <Puces
        effacable
        titre={t('catalogue.note')}
        options={NOTES.map((valeur) => ({
          valeur,
          libelle: t('catalogue.noteMin', { note: formaterNote(valeur) }),
        }))}
        valeur={choix.noteMin}
        onChange={(noteMin) => modifier({ noteMin })}
      />
    </Feuille>
  );
}
