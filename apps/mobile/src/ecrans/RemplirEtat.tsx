import {
  ACCESSOIRES_SECURITE,
  DOCUMENTS_VEHICULE,
  type ReponseReservation,
  schemaEtatDepart,
} from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRemise } from '@/api/etat';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Case } from '@/composants/Case';
import { Champ } from '@/composants/Champ';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { lireNombre } from '@/outils/annonce';
import {
  basculer,
  brouillons,
  lireSaisie,
  NIVEAUX,
  type SaisieDepart,
  trouverEtat,
} from '@/outils/etat';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';
import { useNomControle, Vidange } from './Etat';
import { PhotosEtat } from './PhotosEtat';

/** US-LOU-05 : le loueur contrôle son véhicule avec le client, point par point. */
export function RemplirEtat({
  reservation,
  onEnvoye,
}: {
  reservation: ReponseReservation;
  onEnvoye: () => void;
}) {
  const { t } = useTranslation();
  const nommer = useNomControle();
  const { id, aControler } = reservation;
  const etat = trouverEtat(reservation, 'DEPART');
  const formulaire = useFormulaire<SaisieDepart>(brouillons.get(id) ?? lireSaisie(etat));
  const { valeurs, setErreurs } = formulaire;
  const photographie = etat?.photos.some(({ auteur }) => auteur === 'loueur') ?? false;
  const { photos: photoManquante, ...erreurs } = formulaire.erreurs;
  const erreurPhotos = photographie ? undefined : photoManquante;
  const envoi = useRemise(id);
  const changer = <C extends keyof SaisieDepart>(champ: C, valeur: SaisieDepart[C]) => {
    brouillons.set(id, { ...valeurs, [champ]: valeur });
    formulaire.changer(champ, valeur);
  };

  const kilometrage = lireNombre(valeurs.kilometrage);
  const vidange = lireNombre(valeurs.prochaineVidangeKm);
  const absents = [
    ...ACCESSOIRES_SECURITE.filter((code) => !valeurs.accessoires.includes(code)).map((code) =>
      nommer({ groupe: 'SECURITE', code, libelle: null }),
    ),
    ...aControler.equipements
      .filter((equipement) => !valeurs.equipements.includes(equipement.id))
      .map(({ libelle }) => libelle),
  ];

  const envoyer = () => {
    const saisie = {
      papiers: valeurs.papiers,
      accessoires: valeurs.accessoires,
      // Un équipement a pu être retiré de l'annonce depuis la saisie.
      equipements: aControler.equipements
        .map((equipement) => equipement.id)
        .filter((equipement) => valeurs.equipements.includes(equipement)),
      defauts: valeurs.defauts && valeurs.defauts === 'oui',
      kilometrage: kilometrage ?? undefined,
      niveauCarburant: valeurs.niveau && Number(valeurs.niveau),
      prochaineVidangeKm: aControler.vidange ? (vidange ?? undefined) : undefined,
      remarques: valeurs.remarques.trim() || undefined,
    };
    const corps = formulaire.valider(schemaEtatDepart, saisie);
    const manques = {
      ...(aControler.vidange && vidange === null
        ? { prochaineVidangeKm: t('etat.vidangeObligatoire') }
        : {}),
      ...(valeurs.defauts === 'oui' && !photographie ? { photos: t('etat.photoObligatoire') } : {}),
    };
    if (Object.keys(manques).length > 0) setErreurs((autres) => ({ ...autres, ...manques }));
    if (!corps || Object.keys(manques).length > 0) return;
    envoi.mutate(
      { action: 'remplir', etat: corps },
      {
        onSuccess: () => {
          brouillons.delete(id);
          annoncer(t('etat.envoye'));
          onEnvoye();
        },
      },
    );
  };
  return (
    <>
      {etat?.demandeCorrection && (
        <Bandeau ton="attention" titre={t('etat.correctionDemandee')}>
          {etat.demandeCorrection}
        </Bandeau>
      )}
      <Texte>{t('etat.remplirAide')}</Texte>
      <ListePoints
        titre={t('etat.sections.PAPIERS')}
        aide={t('etat.papiersAide')}
        points={DOCUMENTS_VEHICULE.map((code) => ({
          code,
          nom: nommer({ groupe: 'PAPIERS', code, libelle: null }),
        }))}
        coches={valeurs.papiers}
        onChange={(papiers) => changer('papiers', papiers)}
        erreur={erreurs.papiers}
      />
      <ListePoints
        titre={t('etat.sections.SECURITE')}
        points={ACCESSOIRES_SECURITE.map((code) => ({
          code,
          nom: nommer({ groupe: 'SECURITE', code, libelle: null }),
        }))}
        coches={valeurs.accessoires}
        onChange={(accessoires) => changer('accessoires', accessoires)}
      />
      {aControler.equipements.length > 0 && (
        <ListePoints
          titre={t('etat.sections.EQUIPEMENTS')}
          aide={t('etat.equipementsAide')}
          points={aControler.equipements.map(({ id: code, libelle: nom }) => ({ code, nom }))}
          coches={valeurs.equipements}
          onChange={(equipements) => changer('equipements', equipements)}
        />
      )}
      <Carte titre={t('etat.sections.CARROSSERIE')}>
        <Puces
          titre={t('etat.defauts')}
          options={(['non', 'oui'] as const).map((valeur) => ({
            valeur,
            libelle: t(`etat.choixDefauts.${valeur}`),
          }))}
          valeur={valeurs.defauts}
          onChange={(defauts) => {
            changer('defauts', defauts);
            setErreurs(({ photos: _corrigee, ...autres }) => autres);
          }}
        />
        {erreurs.defauts !== undefined && (
          <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
            {erreurs.defauts}
          </Texte>
        )}
        <Texte variante="petit">
          {t(valeurs.defauts === 'oui' ? 'etat.photosDefauts' : 'etat.photosAide')}
        </Texte>
        <PhotosEtat reservation={reservation} type="DEPART" modifiable erreur={erreurPhotos} />
      </Carte>
      <Carte titre={t('etat.sections.COMPTEUR')}>
        <Champ
          libelle={t('etat.kilometrageKm')}
          value={valeurs.kilometrage}
          onChangeText={(valeur) => changer('kilometrage', valeur)}
          erreur={erreurs.kilometrage}
          inputMode="numeric"
          maxLength={9}
        />
        <View style={{ gap: espaces.s }}>
          <Puces
            titre={t('etat.carburant')}
            options={NIVEAUX.map((valeur) => ({ valeur, libelle: t(`recues.niveaux.${valeur}`) }))}
            valeur={valeurs.niveau}
            onChange={(niveau) => changer('niveau', niveau)}
          />
          {erreurs.niveauCarburant !== undefined && (
            <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
              {erreurs.niveauCarburant}
            </Texte>
          )}
        </View>
        {aControler.vidange && (
          <>
            <Champ
              libelle={t('etat.prochaineVidangeKm')}
              aide={t('etat.vidangeAide')}
              value={valeurs.prochaineVidangeKm}
              onChangeText={(valeur) => changer('prochaineVidangeKm', valeur)}
              erreur={erreurs.prochaineVidangeKm}
              inputMode="numeric"
              maxLength={9}
            />
            {/* Un nombre illisible est signalé sous son champ, à l'envoi. */}
            {kilometrage !== null && vidange !== null && !Number.isNaN(kilometrage + vidange) && (
              <Vidange kilometrage={kilometrage} prochaine={vidange} />
            )}
          </>
        )}
        <Champ
          libelle={t('recues.remarques')}
          value={valeurs.remarques}
          onChangeText={(valeur) => changer('remarques', valeur)}
          erreur={erreurs.remarques}
          maxLength={1000}
          multiline
        />
      </Carte>
      {absents.length > 0 && (
        <Bandeau ton="attention" titre={t('etat.absents')}>
          {t('etat.absentsTexte', { liste: absents.join(', ') })}
        </Bandeau>
      )}
      {(erreurPhotos ?? Object.keys(erreurs)[0]) !== undefined && (
        <Bandeau ton="erreur">{t('etat.aCompleter')}</Bandeau>
      )}
      <BandeauErreur erreur={envoi.error} />
      <Bouton titre={t('etat.envoyer')} enCours={envoi.isPending} onPress={envoyer} />
    </>
  );
}

function ListePoints<T extends string>({
  titre,
  aide,
  points,
  coches,
  onChange,
  erreur,
}: {
  titre: string;
  aide?: string;
  points: { code: T; nom: string }[];
  coches: readonly T[];
  onChange: (coches: T[]) => void;
  erreur?: string;
}) {
  const { t } = useTranslation();
  const complet = points.every(({ code }) => coches.includes(code));
  return (
    <Carte titre={titre}>
      {aide !== undefined && <Texte variante="petit">{aide}</Texte>}
      <View>
        {points.map(({ code, nom }) => (
          <Case
            key={code}
            libelle={nom}
            cochee={coches.includes(code)}
            onChange={(cochee) => onChange(basculer(coches, code, cochee))}
          />
        ))}
      </View>
      {!complet && (
        <Bouton
          genre="lien"
          titre={t('etat.toutCocher')}
          libelle={`${t('etat.toutCocher')} : ${titre}`}
          onPress={() => onChange(points.map(({ code }) => code))}
        />
      )}
      {erreur !== undefined && <Bandeau ton="erreur">{erreur}</Bandeau>}
    </Carte>
  );
}
