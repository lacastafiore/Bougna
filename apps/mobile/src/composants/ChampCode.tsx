import { useTranslation } from 'react-i18next';
import { Champ } from './Champ';

/** Code à 6 chiffres : le téléphone propose celui du SMS reçu. */
export function ChampCode({
  valeur,
  onChange,
  erreur,
  onSubmit,
}: {
  valeur: string;
  onChange: (valeur: string) => void;
  erreur?: string;
  onSubmit?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Champ
      libelle={t('verification.code')}
      value={valeur}
      onChangeText={(saisie) => onChange(saisie.replace(/\D/g, '').slice(0, 6))}
      erreur={erreur}
      inputMode="numeric"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      style={{ fontSize: 24, letterSpacing: 8, textAlign: 'center' }}
      onSubmitEditing={onSubmit}
    />
  );
}
