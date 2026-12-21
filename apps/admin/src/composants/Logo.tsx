import { logo } from '@bougna/ui';
import { useTranslation } from 'react-i18next';

/** Logo entier, ou « b » seul dans le menu étroit : global.css choisit lequel afficher. */
export function Logo({ clair }: { clair?: boolean }) {
  const { t } = useTranslation();
  const symbole = <path d={logo.symbole} fill={logo.bleu} fillRule="evenodd" />;
  return (
    <span className="logo">
      <svg className="logo-symbole" viewBox={logo.cadreSymbole} aria-hidden>
        {symbole}
      </svg>
      <span className="logo-nom">
        <svg viewBox={logo.cadre} role="img" aria-label="Bougna">
          {symbole}
          <path d={logo.lettres} fill={clair ? '#fff' : logo.encre} fillRule="evenodd" />
        </svg>
        <small>{t('navigation.admin')}</small>
      </span>
    </span>
  );
}
