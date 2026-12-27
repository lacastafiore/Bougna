import {
  MESSAGE_MAX,
  type ReponseEchanges,
  type ReponseMessage,
  schemaMessage,
  schemaSignalement,
} from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, KeyboardAvoidingView, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useEchanges,
  useEcrire,
  useMarquerMessagesLus,
  useSignalerMessage,
} from '@/api/messagerie';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { BoutonIcone } from '@/composants/BoutonIcone';
import { Champ } from '@/composants/Champ';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { EST_WEB } from '@/outils/config';
import { formaterInstant, formaterPeriode } from '@/outils/dates';
import { useFormat } from '@/outils/ecran';
import { useFormulaire } from '@/outils/formulaire';
import { useCleIdempotence } from '@/outils/idempotence';
import { annoncer } from '@/outils/memoire';

const LARGEUR = 720;

/** Échanges entre le client et le loueur sur une réservation. */
export function Conversation({ id }: { id: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  // Les onglets restent montés : une conversation cachée n'est ni interrogée, ni lue.
  const visible = useIsFocused();
  const requete = useEchanges(id, visible);
  const { mutate: marquerLus } = useMarquerMessagesLus(id);
  const [signale, setSignale] = useState<string | null>(null);
  const { data, error, hasNextPage, isFetchingNextPage } = requete;
  const conversation = data?.pages[0]?.conversation;
  const connus = new Set<string>();
  // Un message reçu entre deux pages décale la suite : pas de doublon.
  const messages = (data?.pages.flatMap((page) => page.data) ?? []).filter(
    (message) => !connus.has(message.id) && connus.add(message.id),
  );
  const aLire = messages.find(({ deMoi, lu }) => !deMoi && !lu)?.id;
  useEffect(() => {
    if (visible && aLire) marquerLus(aLire);
  }, [visible, aLire, marquerLus]);

  const contact = conversation && (conversation.contact ?? t('avis.ancienMembre'));
  return (
    <KeyboardAvoidingView behavior={EST_WEB ? undefined : 'padding'} style={styles.page}>
      <View style={[styles.barre, { paddingTop: top + espaces.m }]}>
        <View style={styles.colonneEntete}>
          <BoutonIcone
            icone="retour"
            libelle={t('commun.retour')}
            onPress={() => router.dismissTo('/messages')}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Texte variante="sousTitre" numberOfLines={1}>
              {contact ?? t('messagerie.titre')}
            </Texte>
            {conversation && (
              <Texte variante="petit" numberOfLines={1}>
                {`${conversation.vehicule.marque} ${conversation.vehicule.modele} · ${formaterPeriode(conversation.debut, conversation.fin)}`}
              </Texte>
            )}
          </View>
          <Bouton
            genre="lien"
            titre={t('messagerie.reservation')}
            onPress={() =>
              router.navigate(
                { pathname: '/reservations/[id]', params: { id } },
                { withAnchor: true },
              )
            }
          />
        </View>
      </View>
      {!conversation ? (
        <View style={[styles.colonne, styles.attente]}>
          {error ? (
            <EtatErreur erreur={error} reessayer={() => void requete.refetch()} />
          ) : (
            <Squelette hauteurs={[60, 60, 60]} />
          )}
        </View>
      ) : (
        <>
          <FlatList
            // Du bas vers le haut : le dernier message est toujours en vue.
            inverted
            data={messages}
            keyExtractor={({ id: messageId }) => messageId}
            renderItem={({ item }) => (
              <Bulle message={item} onSignaler={() => setSignale(item.id)} />
            )}
            // Liste inversée : ce pied s'affiche en haut, au début de la conversation.
            ListFooterComponent={
              hasNextPage ? (
                <Bouton
                  genre="lien"
                  titre={t('messagerie.precedents')}
                  enCours={isFetchingNextPage}
                  onPress={() => void requete.fetchNextPage()}
                />
              ) : (
                <Texte variante="petit" style={styles.regles}>
                  {t('messagerie.confidentialite')}
                </Texte>
              )
            }
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={[styles.colonne, styles.messages]}
          />
          <View style={[styles.pied, { paddingBottom: bottom + espaces.m }]}>
            <View style={[styles.colonne, { gap: espaces.s }]}>
              {/* Déjà affichée, la conversation reste lisible sans réseau. */}
              <BandeauErreur erreur={error} />
              <Saisie id={id} conversation={conversation} />
            </View>
          </View>
        </>
      )}
      {signale !== null && (
        <Signaler reservationId={id} messageId={signale} onFermer={() => setSignale(null)} />
      )}
    </KeyboardAvoidingView>
  );
}

function Bulle({
  message: { deMoi, texte, masque, date, lu, signale },
  onSignaler,
}: {
  message: ReponseMessage;
  onSignaler: () => void;
}) {
  const { t } = useTranslation();
  const heure = formaterInstant(date);
  return (
    <View style={[styles.rang, deMoi && { alignItems: 'flex-end' }]}>
      <View style={[styles.bulle, deMoi && styles.mienne]}>
        <Texte couleur={deMoi ? 'carte' : 'encre900'} selectable>
          {texte}
        </Texte>
      </View>
      {masque && deMoi && (
        <Texte variante="petit" couleur="ambre700">
          {t('messagerie.masque')}
        </Texte>
      )}
      <View style={styles.details}>
        <Texte variante="petit">
          {deMoi ? `${heure} · ${t(lu ? 'messagerie.lu' : 'messagerie.envoye')}` : heure}
        </Texte>
        {!deMoi &&
          (signale ? (
            <Texte variante="petit">{t('messagerie.signale')}</Texte>
          ) : (
            <Pressable accessibilityRole="button" hitSlop={12} onPress={onSignaler}>
              <Texte variante="petit" couleur="bleu700">
                {t('messagerie.signaler')}
              </Texte>
            </Pressable>
          ))}
      </View>
    </View>
  );
}

function Saisie({
  id,
  conversation: { ouverte, fermeLe, filtree, contact },
}: {
  id: string;
  conversation: ReponseEchanges['conversation'];
}) {
  const { t } = useTranslation();
  const mobile = useFormat() === 'mobile';
  const envoi = useEcrire(id);
  const cle = useCleIdempotence();
  const [texte, setTexte] = useState('');
  // Distingue deux messages identiques d'un même message renvoyé après une coupure.
  const [envoyes, setEnvoyes] = useState(0);
  if (!ouverte) {
    return (
      <Bandeau ton="info">
        {t(contact === null ? 'messagerie.compteSupprime' : 'messagerie.fermee')}
      </Bandeau>
    );
  }
  const saisi = schemaMessage.safeParse({ texte });
  const envoyer = () => {
    if (!saisi.success || envoi.isPending) return;
    const message = saisi.data.texte;
    envoi.mutate(
      { texte: message, cle: cle({ message, envoyes }) },
      {
        onSuccess: () => {
          setEnvoyes((nombre) => nombre + 1);
          setTexte('');
        },
      },
    );
  };
  return (
    <>
      {filtree && <Texte variante="petit">{t('messagerie.filtree')}</Texte>}
      {fermeLe !== null && (
        <Texte variante="petit">
          {t('messagerie.fermeLe', { date: formaterInstant(fermeLe) })}
        </Texte>
      )}
      <BandeauErreur erreur={envoi.error} />
      <View style={styles.saisie}>
        <View style={{ flex: 1 }}>
          <Champ
            libelle={t('messagerie.votreMessage')}
            value={texte}
            onChangeText={setTexte}
            editable={!envoi.isPending}
            maxLength={MESSAGE_MAX}
            multiline
            style={{ maxHeight: 120 }}
            // Sur ordinateur : Entrée envoie, Maj + Entrée passe à la ligne.
            onKeyPress={(evenement) => {
              const touche = evenement.nativeEvent as { key: string; shiftKey?: boolean };
              if (!EST_WEB || mobile || touche.key !== 'Enter' || touche.shiftKey) return;
              evenement.preventDefault();
              envoyer();
            }}
          />
        </View>
        <BoutonIcone
          icone="envoyer"
          libelle={t('messagerie.envoyer')}
          desactive={!saisi.success || envoi.isPending}
          onPress={envoyer}
          style={{ marginBottom: 3 }}
        />
      </View>
    </>
  );
}

function Signaler({
  reservationId,
  messageId,
  onFermer,
}: {
  reservationId: string;
  messageId: string;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const envoi = useSignalerMessage(reservationId);
  const formulaire = useFormulaire({ motif: '' });
  const envoyer = () => {
    const saisie = formulaire.valider(schemaSignalement);
    if (!saisie) return;
    envoi.mutate(
      { id: messageId, ...saisie },
      {
        onSuccess: () => {
          annoncer(t('messagerie.signalementEnvoye'));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t('messagerie.signalerTitre')}
      onFermer={onFermer}
      pied={
        <Bouton
          titre={t('messagerie.signalerEnvoyer')}
          enCours={envoi.isPending}
          onPress={envoyer}
        />
      }
    >
      <Texte>{t('messagerie.signalerTexte')}</Texte>
      <Champ
        libelle={t('messagerie.motif')}
        value={formulaire.valeurs.motif}
        onChangeText={(motif) => formulaire.changer('motif', motif)}
        erreur={formulaire.erreurs.motif}
        maxLength={500}
        multiline
      />
      <BandeauErreur erreur={envoi.error} />
    </Feuille>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.papier },
  barre: {
    alignItems: 'center',
    paddingHorizontal: espaces.l,
    paddingBottom: espaces.m,
    backgroundColor: couleurs.carte,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.trait,
  },
  colonneEntete: {
    width: '100%',
    maxWidth: LARGEUR,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
  },
  colonne: { width: '100%', maxWidth: LARGEUR, alignSelf: 'center' },
  attente: { flex: 1, padding: espaces.l },
  messages: { flexGrow: 1, padding: espaces.l, gap: espaces.m },
  regles: { textAlign: 'center', paddingBottom: espaces.m },
  rang: { alignItems: 'flex-start', gap: 2 },
  bulle: {
    maxWidth: '85%',
    paddingHorizontal: espaces.m,
    paddingVertical: espaces.s,
    borderWidth: 1,
    borderColor: couleurs.trait,
    borderRadius: rayons.carte,
    backgroundColor: couleurs.carte,
  },
  mienne: { backgroundColor: couleurs.bleu600, borderColor: couleurs.bleu600 },
  details: { flexDirection: 'row', gap: espaces.m },
  pied: {
    paddingHorizontal: espaces.l,
    paddingTop: espaces.m,
    backgroundColor: couleurs.carte,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
  saisie: { flexDirection: 'row', alignItems: 'flex-end', gap: espaces.m },
});
