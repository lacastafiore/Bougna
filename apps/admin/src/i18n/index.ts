import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { fr } from './fr';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof fr };
  }
}

void i18next.use(initReactI18next).init({
  lng: 'fr',
  fallbackLng: 'fr',
  resources: { fr: { translation: fr } },
  // React protège déjà l'affichage : pas de double échappement.
  interpolation: { escapeValue: false },
  initAsync: false,
});

export const i18n = i18next;
