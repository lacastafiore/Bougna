import { useTranslation } from 'react-i18next';

/** Roue et nom, comme dans les maquettes. */
export function Logo() {
  const { t } = useTranslation();
  return (
    <span className="logo">
      <svg width="26" height="26" viewBox="0 0 22 22" aria-hidden>
        <circle cx="11" cy="11" r="11" fill="var(--bleu500)" />
        <circle cx="11" cy="11" r="5" fill="none" stroke="#fff" strokeWidth="2" />
        <circle cx="11" cy="11" r="2" fill="#fff" />
      </svg>
      <span className="logo-nom">
        bougna <small>{t('navigation.admin')}</small>
      </span>
    </span>
  );
}
