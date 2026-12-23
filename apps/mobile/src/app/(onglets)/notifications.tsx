import type { ReponseNotification } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { ouvrirLien, useMarquerLu, useNonLues, useNotifications } from '@/api/notifications';
import { useSession } from '@/api/session';
import { usePush } from '@/api/telephone';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { BoutonIcone } from '@/composants/BoutonIcone';
import { Ecran } from '@/composants/Ecran';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide } from '@/composants/Etats';
import { Icone } from '@/composants/Icone';
import { Texte } from '@/composants/Texte';
import { formaterInstant } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { seConnecter } from '@/outils/memoire';
import { grouper, iconeNotification } from '@/outils/notifications';

/** Section 16 : messages reçus, du plus récent au plus ancien. */
export default function Notifications() {
  const { t } = useTranslation();
  const router = useRouter();
  const mobile = useFormat() === 'mobile';
  const statut = useSession((s) => s.statut);
  const push = usePush((s) => s.statut);
  const requete = useNotifications();
  const nonLues = useNonLues();
  const lecture = useMarquerLu();
  if (statut !== 'connecte') {
    return (
      <Ecran>
        <EtatVide
          icone="cloche"
          titre={t('notifications.visiteurTitre')}
          texte={t('notifications.visiteur')}
        >
          <Bouton
            titre={t('connexion.valider')}
            onPress={() => seConnecter(router, '/notifications')}
          />
        </EtatVide>
      </Ecran>
    );
  }

  const groupes = grouper(requete.data?.pages.flatMap((page) => page.data) ?? [], new Date());
  const ouvrir = ({ id, lu, lien }: ReponseNotification) => {
    if (!lu) lecture.mutate(id);
    if (lien) void ouvrirLien(router, lien);
  };
  return (
    <EcranListe
      uneColonne
      requete={requete}
      rendre={(notification) => {
        const groupe = groupes.get(notification.id);
        return (
          <View style={{ gap: espaces.m }}>
            {groupe && (
              <Texte variante="etiquette" accessibilityRole="header">
                {t(`notifications.groupes.${groupe}`)}
              </Texte>
            )}
            <LigneNotification notification={notification} onPress={() => ouvrir(notification)} />
          </View>
        );
      }}
      entete={
        <>
          <View style={styles.entete}>
            {mobile && (
              <BoutonIcone
                icone="retour"
                libelle={t('commun.retour')}
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              />
            )}
            <View style={{ flex: 1 }}>
              <Texte variante="titre">{t('notifications.titre')}</Texte>
              {nonLues > 0 && (
                <Texte variante="petit">{t('notifications.nonLues', { count: nonLues })}</Texte>
              )}
            </View>
            {nonLues > 0 && (
              <Bouton
                genre="lien"
                titre={t('notifications.toutLu')}
                onPress={() => lecture.mutate(undefined)}
              />
            )}
          </View>
          <BandeauErreur erreur={lecture.error} />
          {push === 'refuse' && (
            <View style={{ gap: espaces.s }}>
              <Bandeau ton="info" titre={t('notifications.coupeesTitre')}>
                {t('notifications.coupees')}
              </Bandeau>
              <Bouton
                genre="lien"
                titre={t('notifications.reglages')}
                onPress={() => void Linking.openSettings()}
              />
            </View>
          )}
        </>
      }
      vide={
        <EtatVide
          icone="cloche"
          titre={t('notifications.aucune')}
          texte={t('notifications.aucuneTexte')}
        />
      }
    />
  );
}

function LigneNotification({
  notification: { evenement, titre, contenu, lien, lu, date },
  onPress,
}: {
  notification: ReponseNotification;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        lu ? '' : t('notifications.nonLue'),
        titre,
        contenu,
        formaterInstant(date),
      ]
        .filter(Boolean)
        .join('. ')}
      onPress={onPress}
      style={({ pressed }) => [styles.ligne, !lu && styles.nonLue, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.rond, !lu && { backgroundColor: couleurs.carte }]}>
        <Icone nom={iconeNotification(evenement)} taille={20} />
      </View>
      <View style={{ flex: 1, gap: espaces.xs }}>
        <Texte variante="fort">{titre}</Texte>
        <Texte>{contenu}</Texte>
        <Texte variante="petit">{formaterInstant(date)}</Texte>
      </View>
      {!lu && <View style={styles.point} />}
      {lien !== null && <Icone nom="suite" taille={18} couleur={couleurs.encre300} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center', gap: espaces.m },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    padding: espaces.l,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  nonLue: { backgroundColor: couleurs.bleu50, borderColor: couleurs.bleu100 },
  rond: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.bleu50,
  },
  point: { width: 8, height: 8, borderRadius: 4, backgroundColor: couleurs.bleu600 },
});
