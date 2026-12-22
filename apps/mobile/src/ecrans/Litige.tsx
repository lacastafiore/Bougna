import {
  MotifLitige,
  type ReponseLitige,
  type ReponseReservation,
  schemaCreationLitige,
  schemaMessageLitige,
} from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLitige } from '@/api/litiges';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, Ligne } from '@/composants/Carte';
import { Champ } from '@/composants/Champ';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { formaterInstant } from '@/outils/dates';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';
import { PhotosPreuves } from './PhotosPreuves';

const MOTIFS = Object.values(MotifLitige);

/** Sur la réservation : signaler un problème, ou suivre celui qui est ouvert. */
export function CarteLitige({
  reservation: { id, litiges, litigeOuvert, litigePossible, statut },
}: {
  reservation: ReponseReservation;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  if (!litigePossible && litiges.length === 0) return null;
  return (
    <Carte titre={t('litige.probleme')}>
      {litigeOuvert ? (
        <Bandeau ton="attention" titre={t('litige.enCours')}>
          {t('litige.enCoursTexte')}
        </Bandeau>
      ) : litigePossible ? (
        <Texte>{t(statut === 'TERMINEE' ? 'litige.dernierJour' : 'litige.proposition')}</Texte>
      ) : (
        <Texte>{t('litige.passe')}</Texte>
      )}
      <Bouton
        genre="secondaire"
        icone="alerte"
        titre={t(litigePossible ? 'litige.signaler' : 'litige.voir')}
        onPress={() => router.push({ pathname: '/reservations/[id]/litige', params: { id } })}
      />
    </Carte>
  );
}

export function SignalerProbleme({ reservation: { id } }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const envoi = useLitige(id);
  const formulaire = useFormulaire({
    motif: undefined as MotifLitige | undefined,
    description: '',
  });
  const { valeurs, erreurs, changer } = formulaire;
  const envoyer = () => {
    const litige = formulaire.valider(schemaCreationLitige);
    if (!litige) return;
    envoi.mutate({ action: 'ouvrir', litige }, { onSuccess: () => annoncer(t('litige.signale')) });
  };
  return (
    <Carte titre={t('litige.signaler')}>
      <Bandeau ton="attention" titre={t('litige.role')}>
        {t('litige.roleTexte')}
      </Bandeau>
      <Puces
        titre={t('litige.motif')}
        options={MOTIFS.map((valeur) => ({ valeur, libelle: t(`litige.motifs.${valeur}`) }))}
        valeur={valeurs.motif}
        onChange={(motif) => changer('motif', motif)}
      />
      {erreurs.motif !== undefined && (
        <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
          {erreurs.motif}
        </Texte>
      )}
      <Champ
        libelle={t('litige.description')}
        value={valeurs.description}
        onChangeText={(valeur) => changer('description', valeur)}
        erreur={erreurs.description}
        maxLength={2000}
        multiline
      />
      <Texte variante="petit">{t('litige.photosApres')}</Texte>
      <BandeauErreur erreur={envoi.error} />
      <Bouton titre={t('litige.envoyer')} enCours={envoi.isPending} onPress={envoyer} />
    </Carte>
  );
}

/** Échanges et preuves : rien ne s'efface, tout est lu par l'autre partie et par Bougna. */
export function SuiviLitige({
  reservation: { id, vuePar },
  litige,
}: {
  reservation: ReponseReservation;
  litige: ReponseLitige;
}) {
  const { t } = useTranslation();
  const ouvert = litige.statut === 'OUVERT';
  const photos = useLitige(id);
  const nommer = (auteur: ReponseLitige['messages'][number]['auteur']) =>
    t(auteur === vuePar ? 'litige.vous' : `litige.auteurs.${auteur}`);
  return (
    <>
      <Carte titre={t(`litige.motifs.${litige.motif}`)}>
        <Badge ton={ouvert ? 'attente' : 'neutre'} texte={t(`litige.statuts.${litige.statut}`)} />
        <Ligne
          icone="calendrier"
          libelle={t('litige.signalePar', { auteur: nommer(litige.auteur) })}
          valeur={formaterInstant(litige.ouvertLe)}
        />
        {ouvert ? (
          <Bandeau ton="attention" titre={t('litige.role')}>
            {t('litige.roleTexte')}
          </Bandeau>
        ) : (
          <>
            <Bandeau
              ton={litige.issue === 'ACCORD' ? 'succes' : 'attention'}
              titre={t(`litige.issues.${litige.issue ?? 'ACCORD'}`)}
            >
              {litige.conclusion ?? ''}
            </Bandeau>
            {litige.issue === 'SANS_ACCORD' && <Texte>{t('litige.justice')}</Texte>}
          </>
        )}
      </Carte>
      <Carte titre={t('litige.echanges')}>
        {litige.messages.map(({ id: messageId, auteur, texte, date }) => (
          <View
            key={messageId}
            style={[
              styles.message,
              auteur === vuePar && styles.mien,
              auteur === 'bougna' && styles.bougna,
            ]}
          >
            <Texte variante="fort">{nommer(auteur)}</Texte>
            <Texte couleur="encre900">{texte}</Texte>
            <Texte variante="petit">{formaterInstant(date)}</Texte>
          </View>
        ))}
        {ouvert && <Repondre reservationId={id} litigeId={litige.id} />}
      </Carte>
      <Carte titre={t('litige.photos')}>
        {ouvert && <Texte variante="petit">{t('litige.photosAide')}</Texte>}
        <PhotosPreuves
          photos={litige.photos}
          vuePar={vuePar}
          modifiable={ouvert}
          envoi={{
            isPending: photos.isPending,
            error: photos.error,
            reset: photos.reset,
            ajouter: (photo, legende, fini) =>
              photos.mutate(
                { action: 'photo', litigeId: litige.id, photo, legende },
                { onSuccess: fini },
              ),
          }}
        />
      </Carte>
    </>
  );
}

function Repondre({ reservationId, litigeId }: { reservationId: string; litigeId: string }) {
  const { t } = useTranslation();
  const envoi = useLitige(reservationId);
  const formulaire = useFormulaire({ texte: '' });
  const envoyer = () => {
    const message = formulaire.valider(schemaMessageLitige);
    if (!message) return;
    envoi.mutate(
      { action: 'ecrire', litigeId, ...message },
      { onSuccess: () => formulaire.changer('texte', '') },
    );
  };
  return (
    <>
      <Champ
        libelle={t('litige.message')}
        value={formulaire.valeurs.texte}
        onChangeText={(texte) => formulaire.changer('texte', texte)}
        erreur={formulaire.erreurs.texte}
        maxLength={2000}
        multiline
      />
      <BandeauErreur erreur={envoi.error} />
      <Bouton titre={t('litige.envoyerMessage')} enCours={envoi.isPending} onPress={envoyer} />
    </>
  );
}

const styles = StyleSheet.create({
  message: {
    gap: 2,
    padding: espaces.m,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.papier,
  },
  mien: { backgroundColor: couleurs.bleu50 },
  bougna: { backgroundColor: couleurs.ambre50 },
});
