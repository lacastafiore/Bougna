import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';
import { useConfig } from '@/api/requetes';
import { GroupeReglages, LigneReglage } from '@/composants/Reglages';
import { afficherTelephone } from '@/outils/texte';

/** Téléphone et email de Bougna, réglés par l'administrateur. Rien s'ils sont vides. */
export function Contact() {
  const { t } = useTranslation();
  const { contactTelephone: telephone, contactEmail: email } = useConfig().data ?? {};
  if (!telephone && !email) return null;
  return (
    <GroupeReglages titre={t('contact.titre')}>
      {telephone && (
        <LigneReglage
          icone="telephone"
          titre={t('contact.appeler')}
          aide={afficherTelephone(telephone)}
          onPress={() => void Linking.openURL(`tel:${telephone}`)}
        />
      )}
      {email && (
        <LigneReglage
          icone="message"
          titre={t('contact.ecrire')}
          aide={email}
          onPress={() => void Linking.openURL(`mailto:${email}`)}
        />
      )}
    </GroupeReglages>
  );
}
