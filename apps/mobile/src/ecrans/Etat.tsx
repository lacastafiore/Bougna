import {
  type Controle,
  etatVidange,
  type GroupeControle,
  GROUPES_CONTROLE,
  type ReponseEtatDesLieux,
  type ReponseReservation,
} from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useConfig } from '@/api/requetes';
import { Bandeau } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, Ligne } from '@/composants/Carte';
import { Icone } from '@/composants/Icone';
import { Texte } from '@/composants/Texte';
import type { TypeDocumentVehicule } from '@/outils/annonce';
import { controlesDe } from '@/outils/etat';
import { PhotosEtat } from './PhotosEtat';

/** Nom d'un point contrôlé, dans la langue de l'application. */
export function useNomControle() {
  const { t } = useTranslation();
  return ({ groupe, code, libelle }: Pick<Controle, 'groupe' | 'code' | 'libelle'>): string => {
    if (groupe === 'PAPIERS') return t(`annonce.typesDocuments.${code as TypeDocumentVehicule}`);
    // Un accessoire retiré de la liste depuis garde son code, faute de mieux.
    if (groupe === 'SECURITE') return t(`etat.accessoires.${code as 'CRIC'}`, code);
    return libelle ?? code;
  };
}

/** Prochaine vidange : simple rappel, ou alerte si elle tombe pendant la location. */
export function Vidange({ kilometrage, prochaine }: { kilometrage: number; prochaine: number }) {
  const { t } = useTranslation();
  const seuil = useConfig().data?.alerteVidangeKm ?? 0;
  const { reste, alerte } = etatVidange(kilometrage, prochaine, seuil);
  const nombre = Math.abs(reste).toLocaleString('fr-FR');
  if (alerte === null) return <Texte variante="petit">{t('etat.vidangeReste', { nombre })}</Texte>;
  return (
    <Bandeau ton="attention" titre={t(`etat.vidange.${alerte}`, { nombre })}>
      {t('etat.vidangeConseil')}
    </Bandeau>
  );
}

export type SectionEtat = GroupeControle | 'CARROSSERIE' | 'COMPTEUR';

export const sectionsDe = (etat: ReponseEtatDesLieux): SectionEtat[] => [
  ...GROUPES_CONTROLE.filter((groupe) => controlesDe(etat, groupe).length > 0),
  'CARROSSERIE',
  'COMPTEUR',
];

/** Contenu d'un état des lieux. `sous` ajoute, sous chaque partie, ce que le client doit cocher. */
export function DetailEtat({
  reservation,
  etat,
  modifiable = false,
  sous,
}: {
  reservation: ReponseReservation;
  etat: ReponseEtatDesLieux;
  /** Le client peut ajouter ses propres photos. */
  modifiable?: boolean;
  sous?: (section: SectionEtat) => ReactNode;
}) {
  const { t } = useTranslation();
  const nommer = useNomControle();
  const { kilometrage, niveauCarburant, prochaineVidangeKm, remarques, remarquesClient } = etat;
  // La restitution n'a qu'un relevé et des photos.
  const sections: SectionEtat[] =
    etat.type === 'DEPART' ? sectionsDe(etat) : ['CARROSSERIE', 'COMPTEUR'];
  return sections.map((section) => (
    <Carte key={section} titre={t(`etat.sections.${section}`)}>
      {section === 'CARROSSERIE' ? (
        <>
          {etat.defauts === true && (
            <Bandeau ton="attention" titre={t('etat.defautsSignales')}>
              {t('etat.defautsSignalesTexte')}
            </Bandeau>
          )}
          {etat.defauts === false && <Point nom={t('etat.sansDefaut')} present />}
          {modifiable && <Texte variante="petit">{t('etat.photosClient')}</Texte>}
          <PhotosEtat reservation={reservation} type={etat.type} modifiable={modifiable} />
        </>
      ) : section === 'COMPTEUR' ? (
        <>
          <Ligne
            icone="route"
            libelle={t('etat.kilometrage')}
            valeur={
              kilometrage === null
                ? t('etat.nonReleve')
                : t('recues.km', { nombre: kilometrage.toLocaleString('fr-FR') })
            }
          />
          <Ligne
            icone="carburant"
            libelle={t('etat.carburant')}
            valeur={
              niveauCarburant === null
                ? t('etat.nonReleve')
                : t('etat.pct', { pct: niveauCarburant })
            }
          />
          {prochaineVidangeKm !== null && kilometrage !== null && (
            <>
              <Ligne
                icone="attente"
                libelle={t('etat.prochaineVidange')}
                valeur={t('recues.km', { nombre: prochaineVidangeKm.toLocaleString('fr-FR') })}
              />
              <Vidange kilometrage={kilometrage} prochaine={prochaineVidangeKm} />
            </>
          )}
          {remarques && <Ligne libelle={t('etat.remarquesLoueur')} valeur={remarques} />}
          {remarquesClient && (
            <Ligne libelle={t('etat.remarquesClient')} valeur={remarquesClient} />
          )}
        </>
      ) : (
        controlesDe(etat, section).map((controle) => (
          <Point key={controle.code} nom={nommer(controle)} present={controle.present} />
        ))
      )}
      {sous?.(section)}
    </Carte>
  ));
}

function Point({ nom, present }: { nom: string; present: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={[styles.point, !present && styles.absent]}>
      <Icone
        nom={present ? 'valide' : 'alerte'}
        taille={20}
        couleur={present ? couleurs.vert700 : couleurs.ambre700}
      />
      <Texte style={{ flex: 1 }} couleur="encre900">
        {nom}
      </Texte>
      {!present && (
        <Texte variante="fort" couleur="ambre700">
          {t('etat.absent')}
        </Texte>
      )}
    </View>
  );
}

/** Rappel sur la réservation, pour les deux parties, avec le lien vers le détail. */
export function CarteEtats({
  reservation: { id, etatsDesLieux },
}: {
  reservation: ReponseReservation;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const releves = etatsDesLieux.filter(({ confirmeLoueurLe }) => confirmeLoueurLe !== null);
  if (releves.length === 0) return null;
  return (
    <Carte titre={t('etat.titre')}>
      {releves.map(({ type, kilometrage, niveauCarburant, photos }) => (
        <Ligne
          key={type}
          libelle={t(`recues.etats.${type}`)}
          valeur={
            [
              kilometrage !== null &&
                t('recues.km', { nombre: kilometrage.toLocaleString('fr-FR') }),
              niveauCarburant !== null && t('recues.pct', { pct: niveauCarburant }),
              photos.length > 0 && t('etat.nombrePhotos', { nombre: photos.length }),
            ]
              .filter(Boolean)
              .join(' · ') || t('recues.nonReleve')
          }
        />
      ))}
      <Bouton
        genre="secondaire"
        icone="document"
        titre={t('etat.voir')}
        onPress={() => router.push({ pathname: '/reservations/[id]/etat', params: { id } })}
      />
    </Carte>
  );
}

const styles = StyleSheet.create({
  point: { flexDirection: 'row', alignItems: 'center', gap: espaces.m, minHeight: 28 },
  absent: {
    marginHorizontal: -espaces.s,
    paddingHorizontal: espaces.s,
    paddingVertical: espaces.xs,
    borderRadius: 8,
    backgroundColor: couleurs.ambre50,
  },
});
