import { couleurs, espaces } from '@bougna/ui';
import { useMutation } from '@tanstack/react-query';
import { type Href, usePathname, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { Espace } from '@/api/espace';
import { useNonLues } from '@/api/notifications';
import { useAjouterRole, useMoi } from '@/api/requetes';
import { choisirEspace, fermerSession, useSession } from '@/api/session';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { GroupeReglages, LigneReglage } from '@/composants/Reglages';
import { Texte } from '@/composants/Texte';
import { Contact } from './Contact';
import { estConducteurPret } from './Conducteur';

const ACCUEILS = { client: '/recherche', loueur: '/annonces' } as const;

/** CLI-06 : identité, réglages et changement d'espace. */
export function ListeProfil() {
  const { t } = useTranslation();
  const router = useRouter();
  const chemin = usePathname();
  const espace = useSession((s) => s.espace);
  const { data: moi, error, refetch } = useMoi();
  const nonLues = useNonLues();
  const ajout = useAjouterRole();
  const deconnexion = useMutation({ mutationFn: fermerSession });
  if (!moi) {
    return error ? (
      <EtatErreur erreur={error} reessayer={() => void refetch()} />
    ) : (
      <Squelette hauteurs={[90, 120, 180]} />
    );
  }

  const autre: Espace = espace === 'client' ? 'loueur' : 'client';
  const role = autre === 'client' ? 'CLIENT' : 'LOUEUR';
  const possede = moi.roles.includes(role);
  const changerEspace = async () => {
    try {
      if (!possede) await ajout.mutateAsync({ role });
      await choisirEspace(autre);
      router.replace(ACCUEILS[autre]);
    } catch {
      // L'erreur est affichée par le bandeau.
    }
  };
  const complet = estConducteurPret(moi);
  const ouvrir = (href: Href & string) => ({
    actif: chemin === href,
    onPress: () => router.navigate(href),
  });
  return (
    <View style={{ gap: espaces.xl }}>
      <View style={styles.identite}>
        <View style={styles.avatar}>
          <Texte variante="titre" accessibilityRole="none" couleur="carte">
            {`${moi.prenom.charAt(0)}${moi.nom.charAt(0)}`.toUpperCase()}
          </Texte>
        </View>
        <Texte variante="sousTitre">{`${moi.prenom} ${moi.nom}`}</Texte>
        <Texte variante="petit">
          {`${t(espace === 'client' ? 'profil.roleClient' : 'profil.roleLoueur')} · ${moi.email}`}
        </Texte>
      </View>
      {moi.emailRefuse && (
        <View style={{ gap: espaces.s }}>
          <Bandeau ton="attention">{t('profil.emailRefuse', { email: moi.email })}</Bandeau>
          <Bouton
            genre="secondaire"
            titre={t('email.modifier')}
            onPress={() => router.navigate('/profil/email')}
          />
        </View>
      )}
      {espace === 'loueur' && (
        <GroupeReglages titre={t('profil.activite')}>
          <LigneReglage
            icone="statistiques"
            titre={t('profil.statistiques')}
            aide={t('profil.statistiquesAide')}
            {...ouvrir('/statistiques')}
          />
          <LigneReglage
            icone="revenus"
            titre={t('profil.revenus')}
            aide={t('profil.revenusAide')}
            {...ouvrir('/revenus')}
          />
        </GroupeReglages>
      )}
      <GroupeReglages titre={t('profil.compte')}>
        <LigneReglage
          icone="profil"
          titre={t('profil.informations')}
          aide={t('profil.informationsAide')}
          {...ouvrir('/profil/informations')}
        />
        <LigneReglage
          icone="cloche"
          titre={t('notifications.titre')}
          aide={nonLues > 0 ? t('notifications.nonLues', { count: nonLues }) : undefined}
          {...ouvrir('/notifications')}
        />
        <LigneReglage icone="etoile" titre={t('avis.recus')} {...ouvrir('/profil/avis')} />
        <LigneReglage
          icone="filtres"
          titre={t('preferences.titre')}
          aide={t(
            moi.preferences.push
              ? moi.preferences.emails
                ? 'preferences.tout'
                : 'preferences.pushSeul'
              : moi.preferences.emails
                ? 'preferences.emailsSeuls'
                : 'preferences.essentiel',
          )}
          {...ouvrir('/profil/preferences')}
        />
        {espace === 'client' ? (
          <LigneReglage
            icone="voiture"
            titre={t('profil.conducteur')}
            aide={t(complet ? 'profil.conducteurComplet' : 'profil.conducteurIncomplet')}
            {...ouvrir('/profil/conducteur')}
          />
        ) : (
          <LigneReglage
            icone="identite"
            titre={t('profil.identite')}
            aide={t(`identite.statuts.${moi.statutKyc}.titre`)}
            {...ouvrir('/profil/identite')}
          />
        )}
      </GroupeReglages>
      <GroupeReglages titre={t('profil.espace')}>
        <LigneReglage
          icone="echange"
          titre={t(
            possede
              ? autre === 'client'
                ? 'profil.versClient'
                : 'profil.versLoueur'
              : autre === 'client'
                ? 'profil.devenirClient'
                : 'profil.devenirLoueur',
          )}
          aide={
            possede
              ? undefined
              : t(autre === 'client' ? 'profil.devenirClientAide' : 'profil.devenirLoueurAide')
          }
          enCours={ajout.isPending}
          onPress={() => void changerEspace()}
        />
      </GroupeReglages>
      <BandeauErreur erreur={ajout.error} />
      <Contact />
      <GroupeReglages titre={t('profil.autres')}>
        <LigneReglage
          icone="document"
          titre={t('profil.cgu')}
          onPress={() => router.push('/cgu')}
        />
        <LigneReglage
          icone="sortie"
          titre={t('profil.deconnexion')}
          enCours={deconnexion.isPending}
          onPress={() => deconnexion.mutate()}
        />
        <LigneReglage
          danger
          icone="corbeille"
          titre={t('profil.supprimer')}
          {...ouvrir('/profil/suppression')}
        />
      </GroupeReglages>
      <BandeauErreur erreur={deconnexion.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  identite: { alignItems: 'center', gap: espaces.xs },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    marginBottom: espaces.s,
    backgroundColor: couleurs.encre900,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
