import { useTranslation } from 'react-i18next';
import { useConfig, useMoi } from '@/api/requetes';
import { Bandeau } from '@/composants/Bandeau';
import { formaterInstant } from '@/outils/dates';

/**
 * Décisions de l'administrateur après un litige, à voir dès l'ouverture de
 * l'application, tant qu'elles sont en cours. Le texte est replié ; de quoi
 * contacter Bougna se trouve dans le Profil (Menu du loueur).
 */
export function Sanctions() {
  const { t } = useTranslation();
  const { data: moi } = useMoi();
  const seuil = useConfig().data?.avertissementsAvantSuspension;
  if (!moi?.sanctions.length) return null;
  const avertissements = moi.sanctions.filter(({ type }) => type === 'AVERTISSEMENT');
  const blocages = moi.sanctions.filter(({ type }) => type !== 'AVERTISSEMENT');
  // Sans date de fin, la suspension est automatique : Bougna seul la lève.
  const cas = ({ type, finLe }: (typeof blocages)[number]) =>
    type === 'EXCLUSION' ? type : finLe ? 'SUSPENSION' : 'SUSPENSION_AUTO';
  return (
    <>
      {blocages.map((sanction) => (
        <Bandeau
          key={sanction.id}
          ton="erreur"
          repliable
          titre={t(`sanction.${cas(sanction)}.titre`, {
            date: sanction.finLe ? formaterInstant(sanction.finLe) : '',
          })}
        >
          {t(`sanction.${cas(sanction)}.texte`, { motif: sanction.motif })}
        </Bandeau>
      ))}
      {avertissements.length > 0 && seuil !== undefined && (
        <Bandeau
          ton="attention"
          repliable
          titre={t('sanction.AVERTISSEMENT.titre', { nombre: avertissements.length, seuil })}
        >
          {[
            ...avertissements.map(({ motif, locationsRestantes }) =>
              // Un compte bloqué ne peut pas racheter ses avertissements en louant.
              blocages.length > 0
                ? `• ${motif}`
                : t('sanction.AVERTISSEMENT.ligne', { motif, count: locationsRestantes ?? 0 }),
            ),
            ...(blocages.length === 0 ? [t('sanction.AVERTISSEMENT.risque', { seuil })] : []),
          ].join('\n')}
        </Bandeau>
      )}
    </>
  );
}
