import { type MotifRefusSuppression, schemaSuppressionCompte } from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { ErreurApi } from '@/api/erreurs';
import { oublierSession } from '@/api/session';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Case } from '@/composants/Case';
import { Champ } from '@/composants/Champ';
import { PageProfil } from '@/composants/PageProfil';
import { Texte } from '@/composants/Texte';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

/** Section 20. Deux gestes volontaires : cocher la case et saisir le mot de passe. */
export default function PageSuppression() {
  const { t } = useTranslation();
  const router = useRouter();
  const [confirme, setConfirme] = useState(false);
  const formulaire = useFormulaire({ motDePasse: '' });
  const { valeurs, erreurs, changer } = formulaire;

  const suppression = useMutation({
    mutationFn: async (corps: object) => {
      await api.appeler('/me/delete', { methode: 'POST', corps });
      await oublierSession();
    },
    onSuccess: () => {
      annoncer(t('suppression.faite'));
      router.replace('/');
    },
  });
  const envoyer = () => {
    const corps = formulaire.valider(schemaSuppressionCompte);
    if (!confirme) {
      formulaire.setErreurs((autres) => ({
        ...autres,
        confirme: t('suppression.confirmerErreur'),
      }));
    } else if (corps && !suppression.isPending) suppression.mutate(corps);
  };

  const { error } = suppression;
  const refus =
    error instanceof ErreurApi && error.code === 'SUPPRESSION_IMPOSSIBLE'
      ? (error.details as { motifs: MotifRefusSuppression[] }).motifs
      : null;
  return (
    <PageProfil titre={t('suppression.titre')}>
      <Bandeau ton="erreur" titre={t('suppression.avertissement')}>
        {t('suppression.efface')}
      </Bandeau>
      <Texte>{t('suppression.garde')}</Texte>
      <Champ
        libelle={t('suppression.motDePasse')}
        value={valeurs.motDePasse}
        onChangeText={(valeur) => changer('motDePasse', valeur)}
        erreur={erreurs.motDePasse}
        secureTextEntry
        autoComplete="current-password"
      />
      <Case
        libelle={t('suppression.confirmer')}
        cochee={confirme}
        onChange={(cochee) => {
          setConfirme(cochee);
          formulaire.setErreurs(({ confirme: _corrige, ...autres }) => autres);
        }}
        erreur={erreurs.confirme}
      />
      {refus ? (
        <Bandeau ton="attente" titre={t('suppression.impossible')}>
          {refus.map((motif) => t(`suppression.motifs.${motif}`)).join('\n')}
        </Bandeau>
      ) : (
        <BandeauErreur erreur={error} />
      )}
      <Bouton
        genre="danger"
        titre={t('suppression.valider')}
        onPress={envoyer}
        enCours={suppression.isPending}
      />
    </PageProfil>
  );
}
