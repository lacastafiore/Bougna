import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { api } from '@/api';
import { attenteConseillee } from '@/api/erreurs';
import { useConfig } from '@/api/requetes';
import { useCompteARebours } from '@/outils/ecran';
import { formaterDuree } from '@/outils/messages';
import { Bandeau, BandeauErreur } from './Bandeau';
import { Bouton } from './Bouton';

/** Demande d'un code pour un compte dont on n'a que le numéro. */
export const demanderCode = (
  route: '/auth/otp/send' | '/auth/password/forgot',
  telephone: string,
) => api.appeler(route, { methode: 'POST', corps: { telephone }, publique: true });

/** Renvoi d'un code, une fois le délai imposé par l'API écoulé. */
export function RenvoiCode({
  envoyer,
  dejaEnvoye,
}: {
  envoyer: () => Promise<unknown>;
  dejaEnvoye: boolean;
}) {
  const { t } = useTranslation();
  const delai = useConfig().data?.otpDelaiRenvoiSecondes ?? 60;
  const [restant, lancer] = useCompteARebours();
  const demarre = useRef(false);
  const renvoi = useMutation({
    mutationFn: envoyer,
    onSuccess: () => lancer(delai),
    onError: (erreur) => lancer(attenteConseillee(erreur) ?? 0),
  });
  const { mutate } = renvoi;

  useEffect(() => {
    if (demarre.current) return;
    demarre.current = true;
    if (dejaEnvoye) lancer(delai);
    else mutate();
  }, [dejaEnvoye, delai, lancer, mutate]);

  return (
    <View style={{ gap: 8 }}>
      {renvoi.isSuccess && <Bandeau ton="succes">{t('verification.renvoye')}</Bandeau>}
      <BandeauErreur erreur={renvoi.error} />
      <Bouton
        genre="lien"
        titre={
          restant > 0
            ? t('verification.renvoyerDans', { duree: formaterDuree(restant) })
            : t('verification.renvoyer')
        }
        desactive={restant > 0}
        enCours={renvoi.isPending}
        onPress={() => mutate()}
      />
    </View>
  );
}
