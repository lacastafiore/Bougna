import type { ReponseConfig, ReponseReferentiels } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useVehicules } from '@/api/location';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EcranListe } from '@/composants/EcranListe';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { CarteVehicule } from '@/ecrans/CarteVehicule';
import { ChampsRecherche } from '@/ecrans/ChampsRecherche';
import { ChoixFiltres } from '@/ecrans/ChoixFiltres';
import { type Criteres, elargir, nombreFiltres } from '@/outils/criteres';
import { modifierRecherche, useRecherche } from '@/outils/recherche';

/** CLI-02 : catalogue des véhicules disponibles. */
export default function Catalogue() {
  const { t } = useTranslation();
  const { criteres, regles, referentiels, erreur, reessayer } = useRecherche();
  if (criteres && regles) {
    return <Resultats criteres={criteres} regles={regles} referentiels={referentiels} />;
  }
  return (
    <Ecran titre={t('catalogue.titre')}>
      {erreur ? (
        <EtatErreur erreur={erreur} reessayer={reessayer} />
      ) : (
        <Squelette hauteurs={[180, 44, 130, 130]} />
      )}
    </Ecran>
  );
}

function Resultats({
  criteres,
  regles,
  referentiels,
}: {
  criteres: Criteres;
  regles: ReponseConfig;
  referentiels?: ReponseReferentiels;
}) {
  const { t } = useTranslation();
  const [filtrer, setFiltrer] = useState(false);
  const requete = useVehicules(criteres);
  const { lieu, filtres, tri } = criteres;
  const nbFiltres = nombreFiltres(filtres);
  const total = requete.data?.pages[0]?.meta.total;
  const categories = referentiels?.categories ?? [];
  const rayonElargi = lieu.type === 'position' ? elargir(lieu.rayon) : null;
  return (
    <>
      <EcranListe
        requete={requete}
        rendre={(vehicule, vertical) => <CarteVehicule vehicule={vehicule} vertical={vertical} />}
        entete={
          <>
            <Texte variante="titre">{t('catalogue.titre')}</Texte>
            <ChampsRecherche criteres={criteres} regles={regles} villes={referentiels?.villes} />
            <Puces
              defilant
              titre={t('catalogue.categorie')}
              titreVisible={false}
              options={[
                { valeur: '', libelle: t('catalogue.toutes') },
                ...categories.map(({ id, libelle }) => ({ valeur: id, libelle })),
              ]}
              valeur={filtres.categorieId ?? ''}
              onChange={(categorieId) =>
                modifierRecherche({
                  filtres: { ...filtres, categorieId: categorieId || undefined },
                })
              }
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: espaces.m }}>
              <Texte variante="fort" style={{ flex: 1 }} accessibilityLiveRegion="polite">
                {total === undefined
                  ? ''
                  : t(total > 1 ? 'catalogue.resultats' : 'catalogue.resultat', { nombre: total })}
              </Texte>
              <Bouton
                genre="secondaire"
                icone="filtres"
                titre={
                  nbFiltres > 0
                    ? t('catalogue.filtresActifs', { nombre: nbFiltres })
                    : t('catalogue.filtres')
                }
                onPress={() => setFiltrer(true)}
              />
            </View>
          </>
        }
        vide={
          <EtatVide
            icone="voiture"
            titre={t('catalogue.aucun')}
            texte={t(rayonElargi ? 'catalogue.aucunRayon' : 'catalogue.aucunTexte')}
          >
            {lieu.type === 'position' && rayonElargi !== null && rayonElargi > lieu.rayon && (
              <Bouton
                titre={t('catalogue.elargir', { rayon: rayonElargi })}
                onPress={() => modifierRecherche({ lieu: { ...lieu, rayon: rayonElargi } })}
              />
            )}
            {nbFiltres > 0 && (
              <Bouton
                genre="secondaire"
                titre={t('catalogue.reinitialiser')}
                onPress={() => modifierRecherche({ filtres: {} })}
              />
            )}
          </EtatVide>
        }
      />
      {filtrer && (
        <ChoixFiltres
          filtres={filtres}
          tri={tri}
          categories={categories}
          onAppliquer={modifierRecherche}
          onFermer={() => setFiltrer(false)}
        />
      )}
    </>
  );
}
