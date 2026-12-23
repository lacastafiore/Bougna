import { type Inscription, type ReponseInscription, schemaInscription } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { api } from '@/api';
import { ErreurApi } from '@/api/erreurs';
import { useConfig } from '@/api/requetes';
import { useSession } from '@/api/session';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Case } from '@/composants/Case';
import { Champ, type ChampProps } from '@/composants/Champ';
import { Ecran } from '@/composants/Ecran';
import { Icone } from '@/composants/Icone';
import { Texte } from '@/composants/Texte';
import { ApresConnexion } from '@/ecrans/ApresConnexion';
import { useFormulaire } from '@/outils/formulaire';
import { useInscription } from '@/outils/memoire';

const CHAMPS = [
  ['prenom', { autoComplete: 'given-name' }],
  ['nom', { autoComplete: 'family-name' }],
  ['telephone', { autoComplete: 'tel', inputMode: 'tel', placeholder: '077 12 34 56' }],
  ['email', { autoComplete: 'email', inputMode: 'email', autoCapitalize: 'none' }],
  ['motDePasse', { autoComplete: 'new-password', secureTextEntry: true }],
] as const satisfies [keyof Inscription, Partial<ChampProps>][];

/** Refus de l'API à montrer sous le champ concerné. */
const CHAMP_PAR_CODE: Record<string, string> = {
  TELEPHONE_DEJA_UTILISE: 'telephone',
  EMAIL_DEJA_UTILISE: 'email',
};

/** GEN-01 (US-GEN-01). */
export default function PageInscription() {
  const { t } = useTranslation();
  const router = useRouter();
  const requetes = useQueryClient();
  const config = useConfig();
  const connecte = useSession((s) => s.statut === 'connecte');
  const formulaire = useFormulaire({
    profil: 'CLIENT' as Inscription['profil'],
    prenom: '',
    nom: '',
    telephone: '',
    email: '',
    motDePasse: '',
    cguAcceptees: false,
  });
  const { valeurs, erreurs, changer } = formulaire;

  const inscription = useMutation({
    mutationFn: (corps: Inscription) =>
      api.appeler<ReponseInscription>('/auth/register', {
        methode: 'POST',
        corps,
        publique: true,
      }),
    onSuccess: (enCours) => {
      useInscription.setState({ enCours, codeEnvoye: true });
      router.push('/verification');
    },
    onError: (erreur) => {
      if (!(erreur instanceof ErreurApi)) return;
      const champ = CHAMP_PAR_CODE[erreur.code];
      if (champ) formulaire.setErreurs({ [champ]: erreur.message });
      else formulaire.recevoir(erreur);
      if (erreur.code === 'CGU_OBSOLETES') {
        changer('cguAcceptees', false);
        void requetes.invalidateQueries({ queryKey: ['config'] });
      }
    },
  });
  if (connecte) return <ApresConnexion />;

  const envoyer = () => {
    // Sans la version des CGU, l'acceptation ne vaut rien : on la redemande.
    if (!config.data) return void config.refetch();
    const corps = formulaire.valider(schemaInscription, {
      ...valeurs,
      cguVersion: config.data.cguVersion,
    });
    if (corps && !inscription.isPending) inscription.mutate(corps);
  };
  const aides: Partial<Record<string, string>> = {
    [config.data?.codesCanal === 'SMS' ? 'telephone' : 'email']: t('inscription.codeAide'),
    motDePasse: t('inscription.motDePasseAide'),
  };
  return (
    <Ecran titre={t('inscription.titre')} retour="/connexion" largeur={420} centre>
      <View style={{ gap: espaces.s }} accessibilityRole="radiogroup">
        <Texte variante="etiquette" style={{ textAlign: 'center' }}>
          {t('inscription.profil')}
        </Texte>
        <View style={styles.profils}>
          {(['CLIENT', 'LOUEUR'] as const).map((profil) => {
            const choisi = valeurs.profil === profil;
            return (
              <Pressable
                key={profil}
                accessibilityRole="radio"
                accessibilityState={{ checked: choisi }}
                aria-checked={choisi}
                onPress={() => changer('profil', profil)}
                style={[styles.profil, choisi && styles.choisi]}
              >
                <Icone
                  nom={profil === 'CLIENT' ? 'profil' : 'voiture'}
                  couleur={choisi ? couleurs.bleu600 : couleurs.encre500}
                />
                <Texte variante="fort" style={{ textAlign: 'center' }}>
                  {t(profil === 'CLIENT' ? 'inscription.client' : 'inscription.loueur')}
                </Texte>
              </Pressable>
            );
          })}
        </View>
        <Texte variante="petit" style={{ textAlign: 'center' }}>
          {t('inscription.profilAide')}
        </Texte>
      </View>
      {CHAMPS.map(([champ, reglages]) => (
        <Champ
          key={champ}
          {...reglages}
          libelle={t(`inscription.${champ}`)}
          value={valeurs[champ]}
          onChangeText={(valeur) => changer(champ, valeur)}
          erreur={erreurs[champ]}
          aide={aides[champ]}
        />
      ))}
      <View>
        <Case
          libelle={t('inscription.cgu')}
          cochee={valeurs.cguAcceptees}
          onChange={(cochee) => changer('cguAcceptees', cochee)}
          erreur={erreurs.cguAcceptees}
        />
        <Bouton genre="lien" titre={t('inscription.lireCgu')} onPress={() => router.push('/cgu')} />
      </View>
      <BandeauErreur erreur={inscription.error ?? (config.data ? null : config.error)} />
      <Bouton
        titre={t('inscription.valider')}
        onPress={envoyer}
        enCours={inscription.isPending || config.isFetching}
      />
      <Bouton
        genre="lien"
        titre={t('inscription.seConnecter')}
        onPress={() => router.replace('/connexion')}
      />
    </Ecran>
  );
}

const styles = StyleSheet.create({
  profils: { flexDirection: 'row', gap: espaces.m },
  profil: {
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaces.s,
    padding: espaces.m,
    borderWidth: 2,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  choisi: { borderColor: couleurs.bleu600, backgroundColor: couleurs.bleu50 },
});
