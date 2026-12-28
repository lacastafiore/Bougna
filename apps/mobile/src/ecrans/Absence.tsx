import { type ReponseReservation, schemaReponseAbsence } from '@bougna/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAbsence } from '@/api/absence';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { formaterInstant } from '@/outils/dates';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';
import { formaterMontant } from '@/outils/montants';

/** Bougna n'a pas retenu l'absence : la réservation continue. */
function AbsenceRefusee({ motif }: { motif: string | null }) {
  const { t } = useTranslation();
  return (
    <Bandeau ton="info" titre={t('absence.refusee')}>
      {motif ?? ''}
    </Bandeau>
  );
}

/** Le loueur attend son client : signaler l'absence, puis suivre la réponse. */
export function AbsenceLoueur({
  reservation: { id, statut, debut, absence, absenceDes },
  onSignaler,
}: {
  reservation: ReponseReservation;
  onSignaler: () => void;
}) {
  const { t } = useTranslation();
  const retrait = useAbsence(id);
  const maintenant = new Date();
  if (statut !== 'CONFIRMEE' || maintenant < new Date(debut)) return null;
  if (absence?.statut === 'DECLAREE') {
    const { reponse, texte, repondreAvant } = absence;
    return (
      <>
        <Bandeau
          ton="attente"
          titre={t(reponse ? `absence.reponses.${reponse}` : 'absence.signalee')}
        >
          {[
            reponse ? texte : t('absence.attenteClient', { date: formaterInstant(repondreAvant) }),
            t('absence.suite'),
          ]
            .filter(Boolean)
            .join('\n')}
        </Bandeau>
        <BandeauErreur erreur={retrait.error} />
        <Bouton
          genre="secondaire"
          titre={t('absence.arrivee')}
          enCours={retrait.isPending}
          onPress={() =>
            retrait.mutate(
              { action: 'retirer' },
              { onSuccess: () => annoncer(t('absence.retiree')) },
            )
          }
        />
      </>
    );
  }
  return (
    <>
      {absence?.statut === 'REFUSEE' && <AbsenceRefusee motif={absence.motif} />}
      {absenceDes !== null &&
        (maintenant >= new Date(absenceDes) ? (
          <Bouton genre="secondaire" titre={t('absence.signaler')} onPress={onSignaler} />
        ) : (
          <Texte variante="petit">
            {t('absence.plusTard', { date: formaterInstant(absenceDes) })}
          </Texte>
        ))}
    </>
  );
}

/** Avant de prévenir le client et Bougna. */
export function SignalerAbsence({
  id,
  onFermer,
  onAnnuler,
}: {
  id: string;
  onFermer: () => void;
  /** Donné quand le loueur voulait annuler : l'absence lui évite la pénalité. */
  onAnnuler?: () => void;
}) {
  const { t } = useTranslation();
  const envoi = useAbsence(id);
  return (
    <Feuille
      titre={t('absence.titre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={envoi.error} />
          <Bouton
            titre={t('absence.confirmer')}
            enCours={envoi.isPending}
            onPress={() =>
              envoi.mutate(
                { action: 'signaler' },
                {
                  onSuccess: () => {
                    annoncer(t('absence.envoyee'));
                    onFermer();
                  },
                },
              )
            }
          />
          {onAnnuler && (
            <Bouton genre="lien" titre={t('absence.annulerQuandMeme')} onPress={onAnnuler} />
          )}
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Texte>{t('absence.appelez')}</Texte>
      <Bandeau ton="attention">{t('absence.explication')}</Bandeau>
    </Feuille>
  );
}

/** Le client est signalé absent : il doit répondre sans tarder. */
export function AbsenceClient({
  reservation: { id, statut, absence, conditionsAnnulation },
}: {
  reservation: ReponseReservation;
}) {
  const { t } = useTranslation();
  const envoi = useAbsence(id);
  const [conteste, setConteste] = useState(false);
  if (statut !== 'CONFIRMEE' || !absence) return null;
  if (absence.statut === 'REFUSEE') return <AbsenceRefusee motif={absence.motif} />;
  if (absence.statut !== 'DECLAREE') return null;
  const { reponse } = absence;
  return (
    <>
      <Bandeau ton="attention" titre={t(reponse ? 'absence.repondu' : 'absence.alerte')}>
        {reponse
          ? t(`absence.reponduTexte.${reponse}`)
          : t('absence.alerteTexte', {
              date: formaterInstant(absence.repondreAvant),
              montant: formaterMontant(conditionsAnnulation.at(-1)?.montantRetenu ?? 0),
            })}
      </Bandeau>
      <BandeauErreur erreur={envoi.error} />
      {reponse === null && (
        <Bouton
          titre={t('absence.jArrive')}
          enCours={envoi.isPending}
          onPress={() =>
            envoi.mutate(
              { action: 'repondre', reponse: 'ARRIVE' },
              { onSuccess: () => annoncer(t('absence.reponseEnvoyee')) },
            )
          }
        />
      )}
      {reponse !== 'CONTESTE' && (
        <Bouton
          genre="secondaire"
          titre={t('absence.contester')}
          desactive={envoi.isPending}
          onPress={() => setConteste(true)}
        />
      )}
      {conteste && <Contester id={id} onFermer={() => setConteste(false)} />}
    </>
  );
}

function Contester({ id, onFermer }: { id: string; onFermer: () => void }) {
  const { t } = useTranslation();
  const envoi = useAbsence(id);
  const formulaire = useFormulaire({ texte: '' });
  const envoyer = () => {
    const corps = formulaire.valider(schemaReponseAbsence, {
      reponse: 'CONTESTE',
      texte: formulaire.valeurs.texte.trim() || undefined,
    });
    if (!corps) return;
    envoi.mutate(
      { action: 'repondre', ...corps },
      {
        onSuccess: () => {
          annoncer(t('absence.reponseEnvoyee'));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t('absence.contester')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={envoi.error} />
          <Bouton titre={t('absence.envoyer')} enCours={envoi.isPending} onPress={envoyer} />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Texte>{t('absence.contesterTexte')}</Texte>
      <Champ
        libelle={t('absence.champ')}
        value={formulaire.valeurs.texte}
        onChangeText={(texte) => formulaire.changer('texte', texte)}
        erreur={formulaire.erreurs.texte}
        maxLength={500}
        multiline
      />
    </Feuille>
  );
}
