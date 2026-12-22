import type { ReponsePhotoEtat } from '@bougna/shared';
import { useTranslation } from 'react-i18next';
import { formaterInstant } from '@/outils/formats';

/** Photos des deux parties, avec leur auteur et leur date. */
export function Photos({ photos }: { photos: ReponsePhotoEtat[] }) {
  const { t } = useTranslation();
  if (photos.length === 0) return null;
  return (
    <div className="photos">
      {photos.map((photo) => {
        const nom = [photo.legende, t(`etat.auteurs.${photo.auteur}`), formaterInstant(photo.date)]
          .filter(Boolean)
          .join(' · ');
        return (
          <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
            <img src={photo.miniature} alt={nom} />
            <small className="discret">{nom}</small>
          </a>
        );
      })}
    </div>
  );
}
