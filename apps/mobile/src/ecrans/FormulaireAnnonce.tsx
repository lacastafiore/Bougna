import {
  Boite,
  Carburant,
  ModeReservation,
  type ReponseAnnonce,
  type ReponseConfig,
  type ReponseReferentiels,
  schemaCreationVehicule,
} from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useEnregistrerAnnonce } from '@/api/loueur';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Case } from '@/composants/Case';
import { Champ } from '@/composants/Champ';
import { ListeDeroulante } from '@/composants/ListeDeroulante';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { ChoixMarque } from '@/ecrans/ChoixMarque';
import { lireNombre } from '@/outils/annonce';
import { useFormulaire } from '@/outils/formulaire';
import { localiserVehicule } from '@/outils/position';

interface Position {
  latitude: number;
  longitude: number;
}

const texte = (nombre: number | null | undefined) => (nombre == null ? '' : String(nombre));

const saisieInitiale = (a?: ReponseAnnonce) => ({
  categorieId: a?.categorieId,
  marque: a?.marque ?? '',
  modele: a?.modele ?? '',
  annee: texte(a?.annee),
  immatriculation: a?.immatriculation ?? '',
  boite: a?.boite,
  carburant: a?.carburant,
  nbPlaces: texte(a?.nbPlaces),
  nbPortes: texte(a?.nbPortes),
  climatisation: a?.climatisation ?? true,
  equipementIds: a?.equipementIds ?? [],
  description: a?.description ?? '',
  villeId: a?.villeId,
  zoneId: a?.zoneId ?? undefined,
  adresse: a?.adresse ?? '',
  position: undefined as Position | undefined,
  prixJour: texte(a?.prixJour),
  caution: texte(a?.caution),
  kilometrageInclusJour: texte(a?.kilometrageInclusJour),
  prixKmSupp: texte(a?.prixKmSupp),
  ageMin: texte(a?.ageMin),
  modeReservation: a?.modeReservation,
});
type Saisie = ReturnType<typeof saisieInitiale>;
type ChampTexte = {
  [C in keyof Saisie]: Saisie[C] extends string ? C : never;
}[keyof Saisie];

/** Au format de l'API : un champ facultatif vidé devient null. */
const versCorps = (s: Saisie) => ({
  ...s,
  annee: lireNombre(s.annee),
  nbPlaces: lireNombre(s.nbPlaces),
  nbPortes: lireNombre(s.nbPortes),
  description: s.description.trim() || null,
  zoneId: s.zoneId ?? null,
  adresse: s.adresse.trim() || null,
  prixJour: lireNombre(s.prixJour),
  caution: lireNombre(s.caution),
  kilometrageInclusJour: lireNombre(s.kilometrageInclusJour),
  prixKmSupp: lireNombre(s.prixKmSupp),
  ageMin: lireNombre(s.ageMin),
});

/** US-LOU-02, contrôlé avec le même schéma que l'API. */
export function FormulaireAnnonce({
  annonce,
  referentiels,
  regles,
  onEnregistree,
}: {
  annonce?: ReponseAnnonce;
  referentiels: ReponseReferentiels;
  regles: ReponseConfig;
  onEnregistree: (annonce: ReponseAnnonce) => void;
}) {
  const { t } = useTranslation();
  const formulaire = useFormulaire(saisieInitiale(annonce));
  const enregistrement = useEnregistrerAnnonce(annonce?.id);
  const { valeurs, erreurs, changer } = formulaire;
  const fige =
    annonce !== undefined && annonce.statut !== 'BROUILLON' && annonce.statut !== 'REFUSEE';

  const enregistrer = () => {
    const corps = formulaire.valider(schemaCreationVehicule, versCorps(valeurs));
    if (!corps) return;
    enregistrement.mutate(corps, {
      onSuccess: onEnregistree,
      onError: (erreur) => formulaire.recevoir(erreur),
    });
  };

  const champ = (nom: ChampTexte) => ({
    value: valeurs[nom],
    onChangeText: (valeur: string) => changer(nom, valeur),
    erreur: erreurs[nom],
  });
  const nombre = (nom: ChampTexte) => ({ ...champ(nom), inputMode: 'numeric' as const });
  const erreurDe = (nom: keyof Saisie) =>
    erreurs[nom] !== undefined && (
      <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
        {erreurs[nom]}
      </Texte>
    );
  const zones = referentiels.villes.find(({ id }) => id === valeurs.villeId)?.zones ?? [];
  return (
    <>
      {annonce ? (
        fige && <Bandeau ton="info">{t('formulaireAnnonce.fige')}</Bandeau>
      ) : (
        <Texte>{t('formulaireAnnonce.intro')}</Texte>
      )}
      <Carte titre={t('formulaireAnnonce.vehicule')}>
        <Puces
          titre={t('formulaireAnnonce.categorie')}
          options={referentiels.categories.map(({ id, libelle }) => ({ valeur: id, libelle }))}
          valeur={valeurs.categorieId}
          onChange={(id) => changer('categorieId', id)}
        />
        {erreurDe('categorieId')}
        <ChoixMarque
          valeur={valeurs.marque}
          erreur={erreurs.marque}
          fige={fige}
          onChange={(marque) => changer('marque', marque)}
        />
        <Champ
          libelle={t('formulaireAnnonce.modele')}
          {...champ('modele')}
          editable={!fige}
          maxLength={60}
        />
        <Champ
          libelle={t('formulaireAnnonce.annee')}
          {...nombre('annee')}
          editable={!fige}
          maxLength={4}
        />
        <Champ
          libelle={t('formulaireAnnonce.immatriculation')}
          aide={t('formulaireAnnonce.immatriculationAide')}
          {...champ('immatriculation')}
          editable={!fige}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={15}
        />
        <Puces
          titre={t('formulaireAnnonce.boite')}
          options={Object.values(Boite).map((valeur) => ({
            valeur,
            libelle: t(`vehicule.boites.${valeur}`),
          }))}
          valeur={valeurs.boite}
          onChange={(boite) => changer('boite', boite)}
        />
        {erreurDe('boite')}
        <Puces
          titre={t('vehicule.carburant')}
          options={Object.values(Carburant).map((valeur) => ({
            valeur,
            libelle: t(`vehicule.carburants.${valeur}`),
          }))}
          valeur={valeurs.carburant}
          onChange={(carburant) => changer('carburant', carburant)}
        />
        {erreurDe('carburant')}
        <Champ libelle={t('formulaireAnnonce.places')} {...nombre('nbPlaces')} maxLength={2} />
        <Champ libelle={t('formulaireAnnonce.portes')} {...nombre('nbPortes')} maxLength={1} />
        <View>
          <Texte variante="etiquette">{t('formulaireAnnonce.equipements')}</Texte>
          <Case
            libelle={t('formulaireAnnonce.climatisation')}
            cochee={valeurs.climatisation}
            onChange={(cochee) => changer('climatisation', cochee)}
          />
          {referentiels.equipements.map(({ id, libelle }) => (
            <Case
              key={id}
              libelle={libelle}
              cochee={valeurs.equipementIds.includes(id)}
              onChange={(cochee) =>
                changer(
                  'equipementIds',
                  cochee
                    ? [...valeurs.equipementIds, id]
                    : valeurs.equipementIds.filter((autre) => autre !== id),
                )
              }
            />
          ))}
        </View>
        <Champ
          libelle={t('formulaireAnnonce.description')}
          {...champ('description')}
          multiline
          maxLength={2000}
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />
      </Carte>

      <Carte titre={t('formulaireAnnonce.lieu')}>
        <ListeDeroulante
          libelle={t('formulaireAnnonce.ville')}
          textes={t('choixVille', { returnObjects: true })}
          options={referentiels.villes.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
          valeur={valeurs.villeId}
          erreur={erreurs.villeId}
          onChange={(id) => {
            if (id === valeurs.villeId) return;
            changer('villeId', id);
            changer('zoneId', undefined);
            changer('position', undefined);
          }}
        />
        {zones.length > 0 && (
          <ListeDeroulante
            libelle={t('formulaireAnnonce.quartier')}
            textes={t('choixQuartier', { returnObjects: true })}
            options={zones.map(({ id, nom }) => ({ valeur: id, libelle: nom }))}
            valeur={valeurs.zoneId}
            sansChoix={t('formulaireAnnonce.sansQuartier')}
            erreur={erreurs.zoneId}
            pied={<Texte variante="petit">{t('formulaireAnnonce.quartierAbsent')}</Texte>}
            onChange={(id) => changer('zoneId', id)}
          />
        )}
        <Champ
          libelle={t('formulaireAnnonce.adresse')}
          aide={t('formulaireAnnonce.adresseAide')}
          {...champ('adresse')}
          maxLength={200}
        />
        <PositionExacte
          aide={t(
            annonce ? 'formulaireAnnonce.positionAideModifier' : 'formulaireAnnonce.positionAide',
          )}
          prise={valeurs.position !== undefined}
          onChange={(position) => changer('position', position)}
        />
      </Carte>

      <Carte titre={t('formulaireAnnonce.conditions')}>
        <Champ
          libelle={t('formulaireAnnonce.prixJour')}
          aide={annonce && t('formulaireAnnonce.prixFutur')}
          {...nombre('prixJour')}
          maxLength={10}
        />
        <Champ
          libelle={t('formulaireAnnonce.caution')}
          aide={t('formulaireAnnonce.cautionAide')}
          {...nombre('caution')}
          maxLength={10}
        />
        <Champ
          libelle={t('formulaireAnnonce.kilometrage')}
          aide={t('formulaireAnnonce.kilometrageAide')}
          {...nombre('kilometrageInclusJour')}
          maxLength={5}
        />
        <Champ libelle={t('formulaireAnnonce.prixKm')} {...nombre('prixKmSupp')} maxLength={7} />
        <Champ
          libelle={t('formulaireAnnonce.ageMin')}
          aide={t('formulaireAnnonce.ageMinAide', { age: regles.conducteurAgeMin })}
          {...nombre('ageMin')}
          maxLength={2}
        />
        <Puces
          titre={t('formulaireAnnonce.mode')}
          options={Object.values(ModeReservation).map((valeur) => ({
            valeur,
            libelle: t(`vehicule.modes.${valeur}`),
          }))}
          valeur={valeurs.modeReservation}
          onChange={(mode) => changer('modeReservation', mode)}
        />
        {erreurDe('modeReservation')}
        {valeurs.modeReservation && (
          <Texte variante="petit">
            {t(`formulaireAnnonce.modesAide.${valeurs.modeReservation}`)}
          </Texte>
        )}
      </Carte>

      {Object.keys(erreurs).length > 0 ? (
        <Bandeau ton="erreur">{t('formulaireAnnonce.aCorriger')}</Bandeau>
      ) : (
        <BandeauErreur erreur={enregistrement.error} />
      )}
      <Bouton
        titre={t(annonce ? 'commun.enregistrer' : 'formulaireAnnonce.creer')}
        enCours={enregistrement.isPending}
        onPress={enregistrer}
      />
    </>
  );
}

/** Facultative : sans elle, l'API garde la position connue, ou prend le centre du quartier. */
function PositionExacte({
  aide,
  prise,
  onChange,
}: {
  aide: string;
  prise: boolean;
  onChange: (position: Position | undefined) => void;
}) {
  const { t } = useTranslation();
  const localisation = useMutation({ mutationFn: localiserVehicule });
  const { data } = localisation;
  if (prise) {
    return (
      <>
        <Bandeau ton="succes">{t('formulaireAnnonce.positionPrise')}</Bandeau>
        <Bouton
          genre="lien"
          titre={t('formulaireAnnonce.positionRetirer')}
          onPress={() => onChange(undefined)}
        />
      </>
    );
  }
  return (
    <>
      <Bouton
        genre="secondaire"
        icone="cible"
        titre={t('formulaireAnnonce.position')}
        enCours={localisation.isPending}
        onPress={() =>
          localisation.mutate(undefined, {
            onSuccess: (position) => {
              if (typeof position !== 'string') onChange(position);
            },
          })
        }
      />
      {typeof data === 'string' ? (
        <Bandeau ton="attente">
          {t(
            data === 'refusee'
              ? 'formulaireAnnonce.positionRefusee'
              : 'formulaireAnnonce.positionIndisponible',
          )}
        </Bandeau>
      ) : (
        <Texte variante="petit">{aide}</Texte>
      )}
    </>
  );
}
