import type { ReponsePhotoEtat, ReponseReservation } from '@bougna/shared';
import { espaces, rayons } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useConfig } from '@/api/requetes';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Feuille } from '@/composants/Feuille';
import { Photo } from '@/composants/Photo';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { EST_WEB } from '@/outils/config';
import { formaterInstant } from '@/outils/dates';
import { choisirImage, type FichierChoisi, prendrePhoto } from '@/outils/fichiers';

const ZONES = ['AVANT', 'ARRIERE', 'GAUCHE', 'DROITE', 'TOIT', 'INTERIEUR'] as const;
type Zone = (typeof ZONES)[number];

/** Envoi en cours, partagé par l'ajout et le retrait. */
export interface EnvoiPhoto {
  isPending: boolean;
  error: unknown;
  reset: () => void;
  ajouter: (photo: FichierChoisi, legende: string | undefined, fini: () => void) => void;
  /** Absent : une photo ajoutée ne se retire plus. */
  supprimer?: (id: string, fini: () => void) => void;
}

/** Photos des deux parties, avec leur auteur et leur date ; chacun ajoute les siennes. */
export function PhotosPreuves({
  photos,
  vuePar,
  envoi,
  modifiable = false,
  erreur,
}: {
  photos: ReponsePhotoEtat[];
  vuePar: ReponseReservation['vuePar'];
  envoi: EnvoiPhoto;
  modifiable?: boolean;
  erreur?: string;
}) {
  const { t } = useTranslation();
  const regles = useConfig().data;
  const [zone, setZone] = useState<Zone>();
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [refus, setRefus] = useState<string>();
  const miennes = photos.filter(({ auteur }) => auteur === vuePar).length;
  const complet = regles !== undefined && miennes >= regles.etatPhotosMax;
  const { supprimer } = envoi;
  const visible = photos.find((photo) => photo.id === ouverte);

  const ajouter = async (choisir: () => Promise<FichierChoisi | null | 'refuse'>) => {
    setRefus(undefined);
    envoi.reset();
    try {
      const photo = await choisir();
      if (photo === 'refuse') return setRefus(t('fichier.cameraRefusee'));
      if (!photo) return;
      const taille = regles?.documentTailleMaxMo;
      if (taille && (photo.taille ?? 0) > taille * 1024 * 1024) {
        return setRefus(t('fichier.tropLourd', { taille }));
      }
      envoi.ajouter(photo, zone && t(`etat.zones.${zone}`), () => setZone(undefined));
    } catch {
      setRefus(t('erreurs.inconnue'));
    }
  };
  return (
    <View style={{ gap: espaces.m }}>
      {photos.length > 0 && (
        <View style={styles.grille}>
          {photos.map((photo) => {
            const nom = [photo.legende, t(`etat.auteurs.${photo.auteur}`)]
              .filter(Boolean)
              .join(' · ');
            return (
              <Pressable
                key={photo.id}
                accessibilityRole="button"
                accessibilityLabel={t('etat.voirPhoto', { nom })}
                onPress={() => setOuverte(photo.id)}
                style={({ pressed }) => [styles.case, pressed && { opacity: 0.7 }]}
              >
                <Photo adresse={photo.miniature} cle={`${photo.id}-m`} style={styles.photo} />
                <Texte variante="petit" numberOfLines={2}>
                  {nom}
                </Texte>
              </Pressable>
            );
          })}
        </View>
      )}
      {!modifiable && photos.length === 0 && (
        <Texte variante="petit">{t('etat.aucunePhoto')}</Texte>
      )}
      {modifiable && !complet && (
        <>
          <Puces
            effacable
            titre={t('etat.zone')}
            options={ZONES.map((valeur) => ({ valeur, libelle: t(`etat.zones.${valeur}`) }))}
            valeur={zone}
            onChange={setZone}
          />
          {!EST_WEB && (
            <Bouton
              genre="secondaire"
              icone="photo"
              titre={t(envoi.isPending ? 'etat.envoiPhoto' : 'fichier.photo')}
              enCours={envoi.isPending}
              onPress={() => void ajouter(prendrePhoto)}
            />
          )}
          <Bouton
            genre="secondaire"
            icone="image"
            titre={t(EST_WEB && envoi.isPending ? 'etat.envoiPhoto' : 'fichier.image')}
            enCours={EST_WEB && envoi.isPending}
            desactive={envoi.isPending}
            onPress={() => void ajouter(choisirImage)}
          />
        </>
      )}
      {modifiable && complet && (
        <Texte variante="petit">{t('etat.photosMax', { nombre: regles.etatPhotosMax })}</Texte>
      )}
      {(refus ?? erreur) !== undefined && <Bandeau ton="erreur">{refus ?? erreur}</Bandeau>}
      <BandeauErreur erreur={envoi.error} />
      {visible && (
        <Feuille
          titre={visible.legende ?? t('etat.photo')}
          onFermer={() => setOuverte(null)}
          pied={
            modifiable && supprimer && visible.auteur === vuePar ? (
              <Bouton
                genre="danger"
                titre={t('annonce.supprimerPhoto')}
                enCours={envoi.isPending}
                onPress={() => supprimer(visible.id, () => setOuverte(null))}
              />
            ) : undefined
          }
        >
          <Photo
            entiere
            adresse={visible.url}
            cle={visible.id}
            description={visible.legende ?? t('etat.photo')}
            style={styles.apercu}
          />
          <Texte variante="petit">
            {t('etat.photoPar', {
              auteur: t(`etat.auteurs.${visible.auteur}`),
              date: formaterInstant(visible.date),
            })}
          </Texte>
        </Feuille>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s },
  case: { width: '31%', gap: espaces.xs },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: rayons.champ },
  apercu: { width: '100%', aspectRatio: 4 / 3, borderRadius: rayons.champ },
});
