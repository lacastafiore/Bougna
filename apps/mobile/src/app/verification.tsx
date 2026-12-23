import { type ReponseSession, schemaVerificationOtp } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { ouvrirSession, useSession } from '@/api/session';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { ChampCode } from '@/composants/ChampCode';
import { Ecran } from '@/composants/Ecran';
import { demanderCode, RenvoiCode } from '@/composants/RenvoiCode';
import { Texte } from '@/composants/Texte';
import { ApresConnexion } from '@/ecrans/ApresConnexion';
import { useFormulaire } from '@/outils/formulaire';
import { useInscription } from '@/outils/memoire';

/** GEN-01, seconde étape : le compte n'est actif qu'avec le code reçu. */
export default function Verification() {
  const { t } = useTranslation();
  const router = useRouter();
  const { enCours, codeEnvoye } = useInscription();
  const connecte = useSession((s) => s.statut === 'connecte');
  const formulaire = useFormulaire({ code: '' });

  const verification = useMutation({
    mutationFn: async (corps: object) =>
      ouvrirSession(
        await api.appeler<ReponseSession>('/auth/otp/verify', {
          methode: 'POST',
          corps,
          publique: true,
        }),
      ),
    onSuccess: () => useInscription.setState({ enCours: null }),
  });
  if (connecte) return <ApresConnexion />;
  // Page rechargée : se connecter permet de reprendre l'inscription.
  if (!enCours) return <Redirect href="/connexion" />;

  const { inscriptionId, telephone, canal, destination } = enCours;
  const envoyer = (code: string) => {
    const corps = formulaire.valider(schemaVerificationOtp, { inscriptionId, code });
    if (corps && !verification.isPending) verification.mutate(corps);
  };
  return (
    <Ecran titre={t('verification.titre')} retour="/inscription" largeur={420} centre>
      <Texte style={{ textAlign: 'center' }}>
        {t(`verification.intro.${canal}`, { destination })}
      </Texte>
      <ChampCode
        valeur={formulaire.valeurs.code}
        erreur={formulaire.erreurs.code}
        onChange={(code) => {
          formulaire.changer('code', code);
          if (code.length === 6) envoyer(code);
        }}
        onSubmit={() => envoyer(formulaire.valeurs.code)}
      />
      <BandeauErreur erreur={verification.error} />
      <Bouton
        titre={t('verification.valider')}
        onPress={() => envoyer(formulaire.valeurs.code)}
        enCours={verification.isPending}
      />
      <RenvoiCode
        envoyer={() => demanderCode('/auth/otp/send', telephone)}
        dejaEnvoye={codeEnvoye}
      />
      <Bouton
        genre="lien"
        titre={t('verification.corriger')}
        // Revient au formulaire déjà rempli, s'il est encore ouvert.
        onPress={() => router.dismissTo('/inscription')}
      />
    </Ecran>
  );
}
