import type { Controle, TypeDocument, ReponseEtatDesLieux } from '@bougna/shared';
import { useTranslation } from 'react-i18next';
import { Bandeau, Informations, Section } from '@/composants/Elements';
import { formaterInstant, formaterNombre } from '@/outils/formats';

/** Preuves en cas de désaccord : points contrôlés, relevé, photos et accords datés (US-LOU-05). */
export function EtatDesLieux({ etat }: { etat: ReponseEtatDesLieux }) {
  const { t } = useTranslation();
  const nommer = ({ groupe, code, libelle }: Controle) =>
    groupe === 'PAPIERS'
      ? t(`document.types.${code as TypeDocument}`)
      : groupe === 'SECURITE'
        ? t(`etat.accessoires.${code as 'CRIC'}`, code)
        : (libelle ?? code);
  const absents = etat.controles.filter(({ present }) => !present).map(nommer);
  const km = (nombre: number | null) =>
    nombre === null ? '—' : t('etat.km', { nombre: formaterNombre(nombre) });
  const instant = (date: string | null) => (date ? formaterInstant(date) : t('etat.pasConfirme'));
  return (
    <Section titre={t(`etat.titres.${etat.type}`)}>
      {etat.demandeCorrection && (
        <Bandeau ton="ambre">{t('etat.correction', { motif: etat.demandeCorrection })}</Bandeau>
      )}
      {absents.length > 0 && (
        <Bandeau ton="ambre">{t('etat.absents', { liste: absents.join(', ') })}</Bandeau>
      )}
      <Informations
        lignes={[
          [t('etat.loueur'), instant(etat.confirmeLoueurLe)],
          ...(etat.type === 'DEPART'
            ? ([
                [t('etat.client'), instant(etat.confirmeClientLe)],
                [
                  t('etat.presents'),
                  etat.controles
                    .filter(({ present }) => present)
                    .map(nommer)
                    .join(', ') || '—',
                ],
                [
                  t('etat.defauts'),
                  etat.defauts === null ? '—' : t(etat.defauts ? 'etat.signales' : 'etat.aucun'),
                ],
                [t('etat.vidange'), km(etat.prochaineVidangeKm)],
              ] satisfies [string, string][])
            : []),
          [t('etat.kilometrage'), km(etat.kilometrage)],
          [
            t('etat.carburant'),
            etat.niveauCarburant === null ? '—' : t('etat.pct', { pct: etat.niveauCarburant }),
          ],
          [t('etat.remarquesLoueur'), etat.remarques ?? '—'],
          ...(etat.remarquesClient
            ? ([[t('etat.remarquesClient'), etat.remarquesClient]] satisfies [string, string][])
            : []),
        ]}
      />
      {etat.photos.length > 0 && (
        <div className="photos">
          {etat.photos.map((photo) => {
            const nom = [
              photo.legende,
              t(`etat.auteurs.${photo.auteur}`),
              formaterInstant(photo.date),
            ]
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
      )}
    </Section>
  );
}
