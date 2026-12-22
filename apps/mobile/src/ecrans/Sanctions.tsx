import { useTranslation } from 'react-i18next';
import { useMoi } from '@/api/requetes';
import { Bandeau } from '@/composants/Bandeau';
import { formaterInstant } from '@/outils/dates';

/** Décisions de l'administrateur après un litige, à voir dès l'ouverture de l'application. */
export function Sanctions() {
  const { t } = useTranslation();
  const { data: moi } = useMoi();
  return moi?.sanctions.map(({ id, type, motif, finLe }) => (
    <Bandeau
      key={id}
      ton={type === 'AVERTISSEMENT' ? 'attention' : 'erreur'}
      titre={t(`sanction.${type}.titre`, { date: finLe ? formaterInstant(finLe) : '' })}
    >
      {t(`sanction.${type}.texte`, { motif })}
    </Bandeau>
  ));
}
