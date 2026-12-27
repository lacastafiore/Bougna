import type { ReponseConversation } from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { Link, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useConversations } from '@/api/messagerie';
import { useSession } from '@/api/session';
import { Bouton } from '@/composants/Bouton';
import { Ecran } from '@/composants/Ecran';
import { EcranListe } from '@/composants/EcranListe';
import { EtatVide } from '@/composants/Etats';
import { Photo } from '@/composants/Photo';
import { familles, Texte } from '@/composants/Texte';
import { formaterInstant } from '@/outils/dates';
import { seConnecter } from '@/outils/memoire';

/** Conversations de l'espace client ou de l'espace loueur, la plus récente d'abord. */
export default function PageMessages() {
  const { t } = useTranslation();
  const router = useRouter();
  const { statut, espace } = useSession();
  const requete = useConversations(espace);
  if (statut !== 'connecte') {
    return (
      <Ecran>
        <EtatVide
          icone="bulle"
          titre={t('messagerie.visiteurTitre')}
          texte={t('messagerie.visiteur')}
        >
          <Bouton titre={t('connexion.valider')} onPress={() => seConnecter(router, '/messages')} />
        </EtatVide>
      </Ecran>
    );
  }
  return (
    <EcranListe
      uneColonne
      requete={requete}
      rendre={(conversation) => <LigneConversation conversation={conversation} />}
      entete={<Texte variante="titre">{t('messagerie.titre')}</Texte>}
      vide={
        <EtatVide
          icone="bulle"
          titre={t('messagerie.aucune')}
          texte={t(`messagerie.aucuneTexte.${espace}`)}
        >
          <Bouton
            genre="secondaire"
            titre={t('messagerie.voirReservations')}
            onPress={() => router.navigate('/reservations')}
          />
        </EtatVide>
      }
    />
  );
}

function LigneConversation({
  conversation: { id, contact, vehicule, reference, dernierMessage, nonLus },
}: {
  conversation: ReponseConversation;
}) {
  const { t } = useTranslation();
  const nom = contact ?? t('avis.ancienMembre');
  const texte =
    dernierMessage &&
    (dernierMessage.deMoi
      ? t('messagerie.vous', { texte: dernierMessage.texte })
      : dernierMessage.texte);
  const date = dernierMessage ? formaterInstant(dernierMessage.date) : '';
  const sujet = `${vehicule.marque} ${vehicule.modele} · ${reference}`;
  return (
    <Link href={{ pathname: '/messages/[id]', params: { id } }} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={[
          nom,
          nonLus > 0 ? t('messagerie.nonLus', { count: nonLus }) : '',
          sujet,
          texte,
          date,
        ]
          .filter(Boolean)
          .join('. ')}
        style={StyleSheet.flatten([styles.ligne, nonLus > 0 && styles.nonLue])}
      >
        <Photo adresse={vehicule.miniature} style={styles.photo} />
        <View style={styles.textes}>
          <Texte variante="fort" numberOfLines={1}>
            {nom}
          </Texte>
          <Texte variante="petit" numberOfLines={1}>
            {sujet}
          </Texte>
          <Texte
            numberOfLines={1}
            couleur={nonLus > 0 ? 'encre900' : undefined}
            style={nonLus > 0 && { fontFamily: familles.fort }}
          >
            {texte}
          </Texte>
          <Texte variante="petit">{date}</Texte>
        </View>
        {nonLus > 0 && (
          <View style={styles.nombre}>
            <Texte variante="petit" couleur="carte">
              {nonLus > 9 ? '9+' : nonLus}
            </Texte>
          </View>
        )}
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    padding: espaces.m,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  nonLue: { backgroundColor: couleurs.bleu50, borderColor: couleurs.bleu100 },
  photo: { width: 64, height: 64, borderRadius: rayons.champ },
  textes: { flex: 1, minWidth: 0 },
  nombre: {
    minWidth: 24,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.rouge700,
  },
});
