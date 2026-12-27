import type { ReponseConfig, ReponseReferentiels } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useVehicules } from '@/api/location';
import { useMoi } from '@/api/requetes';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Ecran } from '@/composants/Ecran';
import { EcranListe } from '@/composants/EcranListe';
import { EtatErreur, EtatVide, Squelette } from '@/composants/Etats';
import { Logo } from '@/composants/Logo';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { CarteVehicule } from '@/ecrans/CarteVehicule';
import { ChampsRecherche } from '@/ecrans/ChampsRecherche';
import { ChoixFiltres } from '@/ecrans/ChoixFiltres';
import { Cloche } from '@/ecrans/Cloche';
import { Sanctions } from '@/ecrans/Sanctions';
import { type Criteres, elargir, nombreFiltres } from '@/outils/criteres';
import { useFormat } from '@/outils/ecran';
import { modifierRecherche, nommerLieu, useRecherche } from '@/outils/recherche';

/** CLI-01 et CLI-02 : page d'accueil du client, avec les véhicules disponibles. */
export default function Recherche() {
  const { criteres, regles, referentiels, erreur, reessayer } = useRecherche();
  if (criteres && regles) {
    return <Resultats criteres={criteres} regles={regles} referentiels={referentiels} />;
  }
  return (
    <Ecran largeur={1120}>
      <Accueil />
      {erreur ? (
        <EtatErreur erreur={erreur} reessayer={reessayer} />
      ) : (
        <Squelette hauteurs={[180, 44, 130, 130]} />
      )}
    </Ecran>
  );
}

function Accueil() {
  const { t } = useTranslation();
  const mobile = useFormat() === 'mobile';
  const { data: moi } = useMoi();
  return (
    <>
      {mobile && (
        <View style={styles.marque}>
          <Logo />
          <Cloche />
        </View>
      )}
      <View>
        <Texte>
          {moi ? t('accueil.bonjourPrenom', { prenom: moi.prenom }) : t('accueil.bonjour')}
        </Texte>
        <Texte variante="titre">{t('accueil.question')}</Texte>
      </View>
      <Sanctions />
    </>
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
            <Accueil />
            <Carte>
              <ChampsRecherche criteres={criteres} regles={regles} villes={referentiels?.villes} />
            </Carte>
            <Puces
              defilant
              titre={t('catalogue.categorie')}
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
              <View style={{ flex: 1 }}>
                <Texte variante="sousTitre">
                  {t('accueil.disponibles', { lieu: nommerLieu(lieu, referentiels?.villes) })}
                </Texte>
                <Texte variante="petit" accessibilityLiveRegion="polite">
                  {total === undefined
                    ? ''
                    : t(total > 1 ? 'catalogue.resultats' : 'catalogue.resultat', {
                        nombre: total,
                      })}
                </Texte>
              </View>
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

const styles = StyleSheet.create({
  marque: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
