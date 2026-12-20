import {
  type ReponseActivation,
  type ReponsePreparation,
  type ReponseSession,
  schemaActivationDoubleAuthentification,
  schemaCodeDoubleAuthentification,
} from '@bougna/shared';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { adopterSession, entrer, fermerSession } from '@/api/session';
import { messageErreur } from '@/outils/messages';
import { annoncer } from './Annonces';
import { Champ } from './Champ';
import { Bandeau } from './Elements';
import { QrCode } from './QrCode';

const poster =
  <T,>(chemin: string) =>
  (corps: object) =>
    api.appeler<T>(`/auth/2fa/${chemin}`, { methode: 'POST', corps });

type SchemaCode =
  typeof schemaActivationDoubleAuthentification | typeof schemaCodeDoubleAuthentification;

/** Lit et contrôle le code du formulaire avant l'envoi. */
function useCode(schema: SchemaCode, envoyer: (corps: { code: string }) => void) {
  const [erreur, setErreur] = useState<string>();
  function valider(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const lu = schema.safeParse(Object.fromEntries(new FormData(evenement.currentTarget)));
    setErreur(lu.error?.issues[0]?.message);
    if (lu.success) envoyer(lu.data);
  }
  return { erreur, valider };
}

/** Dernière étape de la connexion, quand le mot de passe est bon. */
export function EtapeDoubleAuthentification({ activer }: { activer: boolean }) {
  const { t } = useTranslation();
  // Changer de compte ferait perdre les codes, affichés une seule fois.
  const [codesAffiches, setCodesAffiches] = useState(false);
  const sortie = useMutation({
    mutationFn: fermerSession,
    onError: (erreur) => annoncer(messageErreur(erreur)),
  });
  return (
    <>
      {activer ? (
        <Activation terminer={entrer} surCodes={() => setCodesAffiches(true)} />
      ) : (
        <SaisieCode />
      )}
      {!codesAffiches && (
        <button
          type="button"
          className="lien"
          onClick={() => sortie.mutate()}
          disabled={sortie.isPending}
        >
          {t('doubleAuthentification.autreCompte')}
        </button>
      )}
    </>
  );
}

function SaisieCode() {
  const { t } = useTranslation();
  const [secours, setSecours] = useState(false);
  const verification = useMutation({
    mutationFn: poster<ReponseSession>('verify'),
    onSuccess: (session) => {
      adopterSession(session);
      entrer(session);
    },
  });
  const { erreur, valider } = useCode(schemaCodeDoubleAuthentification, (corps) => {
    if (!verification.isPending) verification.mutate(corps);
  });
  return (
    <form onSubmit={valider} method="post" noValidate>
      <p>{t(secours ? 'doubleAuthentification.secoursIntro' : 'doubleAuthentification.intro')}</p>
      {verification.isError && <Bandeau ton="rouge">{messageErreur(verification.error)}</Bandeau>}
      <Champ
        key={secours ? 'secours' : 'code'}
        nom="code"
        libelle={t(secours ? 'doubleAuthentification.secours' : 'doubleAuthentification.code')}
        erreur={erreur}
        autoFocus
        {...(secours
          ? { autoComplete: 'off', autoCapitalize: 'characters', maxLength: 14 }
          : { autoComplete: 'one-time-code', inputMode: 'numeric', maxLength: 7 })}
      />
      <button type="submit" className="bouton principal" disabled={verification.isPending}>
        {t(verification.isPending ? 'commun.chargement' : 'doubleAuthentification.valider')}
      </button>
      <button type="button" className="lien" onClick={() => setSecours(!secours)}>
        {t(
          secours
            ? 'doubleAuthentification.utiliserCode'
            : 'doubleAuthentification.utiliserSecours',
        )}
      </button>
    </form>
  );
}

/** Associe un téléphone, puis montre les codes de secours, une seule fois. */
function Activation({
  terminer,
  surCodes,
}: {
  terminer: (session: ReponseSession) => void;
  surCodes: () => void;
}) {
  const { t } = useTranslation();
  const preparation = useMutation({ mutationFn: poster<ReponsePreparation>('setup') });
  const activation = useMutation({
    mutationFn: poster<ReponseActivation>('enable'),
    onSuccess: (session) => {
      // L'ancienne session vient d'être fermée : la nouvelle sert dès maintenant.
      adopterSession(session);
      surCodes();
    },
  });
  const { erreur, valider } = useCode(schemaActivationDoubleAuthentification, (corps) => {
    if (!activation.isPending) activation.mutate(corps);
  });

  if (activation.data) {
    const { codesSecours, ...session } = activation.data;
    return <CodesSecours codes={codesSecours} terminer={() => terminer(session)} />;
  }
  if (!preparation.data) {
    return (
      <div className="etape">
        <p>{t('doubleAuthentification.activerIntro')}</p>
        <p className="discret">{t('doubleAuthentification.application')}</p>
        {preparation.isError && <Bandeau ton="rouge">{messageErreur(preparation.error)}</Bandeau>}
        <button
          type="button"
          className="bouton principal"
          onClick={() => preparation.mutate({})}
          disabled={preparation.isPending}
        >
          {t(preparation.isPending ? 'commun.chargement' : 'doubleAuthentification.commencer')}
        </button>
      </div>
    );
  }
  const { secret, adresse } = preparation.data;
  return (
    <form onSubmit={valider} method="post" noValidate>
      <p>{t('doubleAuthentification.scanner')}</p>
      <QrCode contenu={adresse} libelle={t('doubleAuthentification.qrCode')} />
      <p className="discret">
        {t('doubleAuthentification.saisirCle')}
        <code className="cle">{secret.match(/.{1,4}/g)?.join(' ')}</code>
      </p>
      {activation.isError && <Bandeau ton="rouge">{messageErreur(activation.error)}</Bandeau>}
      <Champ
        nom="code"
        libelle={t('doubleAuthentification.code')}
        erreur={erreur}
        autoComplete="one-time-code"
        inputMode="numeric"
        maxLength={7}
      />
      <button type="submit" className="bouton principal" disabled={activation.isPending}>
        {t(activation.isPending ? 'commun.chargement' : 'doubleAuthentification.activer')}
      </button>
    </form>
  );
}

function CodesSecours({ codes, terminer }: { codes: string[]; terminer: () => void }) {
  const { t } = useTranslation();
  async function copier() {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      annoncer(t('doubleAuthentification.copies'));
    } catch {
      annoncer(t('doubleAuthentification.copieImpossible'));
    }
  }
  return (
    <div className="etape">
      <Bandeau ton="ambre">{t('doubleAuthentification.codesIntro')}</Bandeau>
      <ul className="codes-secours">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <button type="button" className="bouton" onClick={() => void copier()}>
        {t('doubleAuthentification.copier')}
      </button>
      <button type="button" className="bouton principal" onClick={terminer}>
        {t('doubleAuthentification.codesNotes')}
      </button>
    </div>
  );
}

/** Nouveau téléphone, ou nouveaux codes de secours, depuis le menu. */
export function ChangementTelephone({ fermer }: { fermer: () => void }) {
  const { t } = useTranslation();
  const dialogue = useRef<HTMLDialogElement>(null);
  const idTitre = useId();
  // Les codes ne s'affichent qu'une fois : Échap ne doit pas les faire disparaître.
  const [codesAffiches, setCodesAffiches] = useState(false);
  useEffect(() => dialogue.current?.showModal(), []);
  return (
    <dialog
      ref={dialogue}
      className="dialogue"
      aria-labelledby={idTitre}
      onCancel={(evenement) => {
        if (codesAffiches) evenement.preventDefault();
      }}
      onClose={fermer}
    >
      <div className="etape">
        <h2 id={idTitre}>{t('doubleAuthentification.titre')}</h2>
        {!codesAffiches && <p>{t('doubleAuthentification.changer')}</p>}
        <Activation
          surCodes={() => setCodesAffiches(true)}
          terminer={() => {
            annoncer(t('doubleAuthentification.change'));
            fermer();
          }}
        />
        {!codesAffiches && (
          <button type="button" className="bouton" onClick={fermer}>
            {t('commun.fermer')}
          </button>
        )}
      </div>
    </dialog>
  );
}
