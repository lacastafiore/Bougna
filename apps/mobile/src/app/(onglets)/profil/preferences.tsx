import { useTranslation } from 'react-i18next';
import { useChoisirNotifications, useMoi } from '@/api/requetes';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Interrupteur } from '@/composants/Interrupteur';
import { PageProfil } from '@/composants/PageProfil';
import { GroupeReglages } from '@/composants/Reglages';
import { Texte } from '@/composants/Texte';

const CANAUX = ['push', 'emails'] as const;

/** Section 16 : chacun coupe le push et les emails, sauf les emails obligatoires. */
export default function PagePreferences() {
  const { t } = useTranslation();
  const { data: moi, error, refetch } = useMoi();
  const choix = useChoisirNotifications();
  // Le bouton suit le doigt ; en cas de refus, il revient à sa place.
  const valeurs = moi && { ...moi.preferences, ...(choix.isPending ? choix.variables : {}) };
  return (
    <PageProfil titre={t('preferences.titre')}>
      {valeurs ? (
        <>
          <Texte>{t('preferences.intro')}</Texte>
          <GroupeReglages titre={t('preferences.canaux')}>
            {CANAUX.map((canal) => (
              <Interrupteur
                key={canal}
                libelle={t(`preferences.${canal}`)}
                aide={t(`preferences.${canal}Aide`)}
                actif={valeurs[canal] ?? true}
                desactive={choix.isPending}
                onChange={(actif) => choix.mutate({ [canal]: actif })}
              />
            ))}
          </GroupeReglages>
          <BandeauErreur erreur={choix.error} />
          {!valeurs.push && !valeurs.emails && (
            <Bandeau ton="attention">{t('preferences.sansRappel')}</Bandeau>
          )}
          <Bandeau ton="info" titre={t('preferences.obligatoiresTitre')}>
            {t('preferences.obligatoires')}
          </Bandeau>
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[50, 140, 90]} />
      )}
    </PageProfil>
  );
}
