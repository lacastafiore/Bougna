import type { ReponseAnnonce, ReponseConfig } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAjouterPhotos, useRangerPhotos } from '@/api/loueur';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Feuille } from '@/composants/Feuille';
import { Photo } from '@/composants/Photo';
import { Texte } from '@/composants/Texte';
import { deplacer } from '@/outils/annonce';
import { EST_WEB } from '@/outils/config';
import { choisirImages, type FichierChoisi, prendrePhoto } from '@/outils/fichiers';

/** US-LOU-02 : ajout, ordre et suppression des photos. */
export function PhotosAnnonce({
  annonce: { id, photos, statut },
  regles: { photosMin, photosMax, documentTailleMaxMo },
}: {
  annonce: ReponseAnnonce;
  regles: ReponseConfig;
}) {
  const { t } = useTranslation();
  const ajout = useAjouterPhotos(id);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [refus, setRefus] = useState<string>();
  const places = photosMax - photos.length;
  const archivee = statut === 'ARCHIVEE';

  const ajouter = async (choisir: () => Promise<FichierChoisi[] | 'refuse'>) => {
    setRefus(undefined);
    ajout.reset();
    try {
      const choix = await choisir();
      if (choix === 'refuse') {
        setRefus(t('fichier.cameraRefusee'));
        return;
      }
      const maximum = documentTailleMaxMo * 1024 * 1024;
      const legeres = choix.filter(({ taille = 0 }) => taille <= maximum);
      if (legeres.length < choix.length) {
        setRefus(t('fichier.tropLourd', { taille: documentTailleMaxMo }));
      }
      // Un navigateur ignore la limite de sélection.
      const gardees = legeres.slice(0, places);
      if (gardees.length < legeres.length) {
        setRefus(t('annonce.photosEnTrop', { nombre: gardees.length }));
      }
      if (gardees.length > 0) ajout.mutate(gardees);
    } catch {
      setRefus(t('erreurs.inconnue'));
    }
  };
  const index = photos.findIndex((photo) => photo.id === ouverte);
  return (
    <Carte titre={t('annonce.photos', { nombre: photos.length, maximum: photosMax })}>
      {!archivee && (
        <Texte variante="petit">{t('annonce.photosAide', { minimum: photosMin })}</Texte>
      )}
      {photos.length > 0 && (
        <View style={styles.grille}>
          {photos.map((photo, i) => (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              accessibilityLabel={t('annonce.photo', { numero: i + 1 })}
              disabled={archivee}
              onPress={() => setOuverte(photo.id)}
              style={({ pressed }) => [styles.case, pressed && { opacity: 0.7 }]}
            >
              <Photo adresse={photo.miniature} style={styles.photo} />
              {i === 0 && (
                <View style={styles.couverture}>
                  <Texte variante="petit" couleur="carte">
                    {t('annonce.couverture')}
                  </Texte>
                </View>
              )}
            </Pressable>
          ))}
        </View>
      )}
      {!archivee && places > 0 && (
        <>
          <Bouton
            genre="secondaire"
            icone="image"
            titre={t(ajout.isPending ? 'annonce.envoiPhotos' : 'annonce.ajouterPhotos')}
            enCours={ajout.isPending}
            onPress={() => void ajouter(() => choisirImages(places))}
          />
          {!EST_WEB && (
            <Bouton
              genre="secondaire"
              icone="photo"
              titre={t('annonce.photographier')}
              desactive={ajout.isPending}
              onPress={() =>
                void ajouter(async () => {
                  const photo = await prendrePhoto();
                  return photo === 'refuse' ? photo : photo ? [photo] : [];
                })
              }
            />
          )}
        </>
      )}
      {refus !== undefined && <Bandeau ton="attente">{refus}</Bandeau>}
      <BandeauErreur erreur={ajout.error} />
      {index >= 0 && (
        <ActionsPhoto
          annonceId={id}
          ids={photos.map((photo) => photo.id)}
          index={index}
          adresse={photos[index]?.url ?? null}
          onFermer={() => setOuverte(null)}
        />
      )}
    </Carte>
  );
}

function ActionsPhoto({
  annonceId,
  ids,
  index,
  adresse,
  onFermer,
}: {
  annonceId: string;
  ids: string[];
  index: number;
  adresse: string | null;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const rangement = useRangerPhotos(annonceId);
  const id = ids[index] ?? '';
  const placer = (vers: number) =>
    rangement.mutate({ photoIds: deplacer(ids, id, vers) }, { onSuccess: onFermer });
  const occupe = rangement.isPending;
  return (
    <Feuille
      titre={t('annonce.photoTitre', { numero: index + 1 })}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={rangement.error} />
          <Bouton
            genre="danger"
            titre={t('annonce.supprimerPhoto')}
            desactive={occupe}
            onPress={() => rangement.mutate({ supprimer: id }, { onSuccess: onFermer })}
          />
        </>
      }
    >
      <Photo adresse={adresse} style={styles.apercu} />
      {index > 0 && (
        <Bouton
          genre="secondaire"
          titre={t('annonce.mettreCouverture')}
          desactive={occupe}
          onPress={() => placer(0)}
        />
      )}
      {index > 1 && (
        <Bouton
          genre="secondaire"
          titre={t('annonce.avancer')}
          desactive={occupe}
          onPress={() => placer(index - 1)}
        />
      )}
      {index < ids.length - 1 && (
        <Bouton
          genre="secondaire"
          titre={t('annonce.reculer')}
          desactive={occupe}
          onPress={() => placer(index + 1)}
        />
      )}
    </Feuille>
  );
}

const styles = StyleSheet.create({
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: espaces.s },
  case: { width: '31%', borderRadius: rayons.champ, overflow: 'hidden' },
  photo: { width: '100%', aspectRatio: 4 / 3 },
  couverture: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingVertical: 2,
    backgroundColor: couleurs.encre900,
  },
  apercu: { width: '100%', aspectRatio: 4 / 3, borderRadius: rayons.champ },
});
