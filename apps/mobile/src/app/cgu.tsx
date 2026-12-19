import { useTranslation } from 'react-i18next';
import { useConfig } from '@/api/requetes';
import { Bandeau } from '@/composants/Bandeau';
import { Ecran } from '@/composants/Ecran';
import { Texte } from '@/composants/Texte';

/**
 * Texte provisoire : remplacer `cgu.texte` et augmenter le paramètre
 * `cgu.version` quand le texte validé par un juriste est disponible.
 */
export default function Cgu() {
  const { t } = useTranslation();
  const version = useConfig().data?.cguVersion;
  return (
    <Ecran titre={t('cgu.titre')} retour="/inscription">
      {version !== undefined && <Texte variante="petit">{t('cgu.version', { version })}</Texte>}
      <Bandeau ton="attente" titre={t('cgu.provisoire')}>
        {t('cgu.texte')}
      </Bandeau>
    </Ecran>
  );
}
