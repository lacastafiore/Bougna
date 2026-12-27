'use client';

import {
  FILTRES_LITIGES,
  IssueLitige,
  JOURS_SUSPENSION_MAX,
  type ReponseDetailLitige,
  type ReponseSanction,
  schemaClotureLitige,
  schemaMessageLitige,
  schemaSanction,
  StatutLitige,
  TypeSanction,
} from '@bougna/shared';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDetailLitige, useLitiges } from '@/api/litiges';
import { useDecision } from '@/api/requetes';
import { annoncer } from '@/composants/Annonces';
import { Champ } from '@/composants/Champ';
import { Decision } from '@/composants/Decision';
import {
  Badge,
  Bandeau,
  Chargement,
  EtatErreur,
  Informations,
  Section,
} from '@/composants/Elements';
import { Fenetre } from '@/composants/Fenetre';
import { File } from '@/composants/File';
import { Photos } from '@/composants/Photos';
import { formaterInstant, formaterMontant } from '@/outils/formats';
import { useFiltre } from '@/outils/useFiltre';
import { EtatDesLieux } from './EtatDesLieux';

/** Suspendu par ses avertissements : sans date de fin, jusqu'à la décision d'un administrateur. */
const estAutomatique = ({ type, finLe }: ReponseSanction) =>
  type === TypeSanction.SUSPENSION && !finLe;

/** Médiation entre client et loueur, réservée à l'administrateur. Aucun effet sur l'argent. */
export function Litiges() {
  const { t } = useTranslation();
  const { filtre, modifier } = useFiltre(FILTRES_LITIGES);
  const liste = useLitiges(filtre.statut, filtre.page);
  return (
    <File
      titre={t('litige.titre')}
      sousTitre={t('litige.sousTitre')}
      vide={t(`litige.vides.${filtre.statut}`)}
      statuts={FILTRES_LITIGES}
      libelle={(statut) => t(`litige.filtres.${statut}`)}
      filtre={filtre}
      modifier={modifier}
      liste={liste}
      identifier={({ id }) => id}
      ligne={({ vehicule, reference, client, loueur, motif, ouvertLe }) => (
        <>
          <span className="ligne-texte">
            <b>{vehicule}</b>
            <small>
              {reference} · {formaterInstant(ouvertLe)}
            </small>
            <small>
              {client} → {loueur}
            </small>
          </span>
          <Badge ton="ambre">{t(`litige.motifs.${motif}`)}</Badge>
        </>
      )}
      detail={(id) => <Dossier key={id} id={id} />}
    />
  );
}

function Dossier({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useDetailLitige(id);
  if (isPending) return <Chargement />;
  if (!data) return <EtatErreur erreur={error} reessayer={() => void refetch()} />;
  return <Contenu litige={data} />;
}

function Contenu({ litige }: { litige: ReponseDetailLitige }) {
  const { t } = useTranslation();
  const [fenetre, setFenetre] = useState<'message' | 'sanction' | 'cloture' | null>(null);
  const [aLever, setALever] = useState<ReponseSanction | null>(null);
  const fermer = () => setFenetre(null);
  const { reservation, statut, issue } = litige;
  const ouvert = statut === StatutLitige.OUVERT;
  return (
    <article className="carte dossier">
      <header>
        <h2>{reservation.vehicule}</h2>
        <Badge ton={ouvert ? 'ambre' : 'gris'}>{t(`litige.statuts.${statut}`)}</Badge>
      </header>
      <Bandeau ton="bleu">{t('litige.role')}</Bandeau>
      {issue && (
        <Bandeau ton={issue === IssueLitige.ACCORD ? 'vert' : 'ambre'}>
          <b>{t(`litige.issues.${issue}`)}</b> : {litige.conclusion}
        </Bandeau>
      )}
      <Informations
        lignes={[
          [t('litige.motif'), t(`litige.motifs.${litige.motif}`)],
          [t('litige.signalePar'), t(`litige.auteurs.${litige.auteur}`)],
          [t('litige.ouvertLe'), formaterInstant(litige.ouvertLe)],
          ...(litige.closLe
            ? ([[t('litige.closLe'), formaterInstant(litige.closLe)]] satisfies [string, string][])
            : []),
          [
            t('transaction.reference'),
            <Link key="lien" href={`/transactions?dossier=${reservation.id}`}>
              {reservation.reference}
            </Link>,
          ],
          [t('transaction.statut'), t(`transaction.statuts.${reservation.statut}`)],
          [t('transaction.debut'), formaterInstant(reservation.debut)],
          [t('transaction.fin'), formaterInstant(reservation.fin)],
          [t('transaction.caution'), formaterMontant(reservation.caution)],
        ]}
      />
      <Section titre={t('litige.echanges')}>
        <ol className="historique">
          {litige.messages.map(({ id, auteur, texte, date }) => (
            <li key={id}>
              <b>{t(`litige.auteurs.${auteur}`)}</b>
              <small>{formaterInstant(date)}</small>
              <p className="message">{texte}</p>
            </li>
          ))}
        </ol>
        <Photos photos={litige.photos} />
        <p>
          <Link href={`/signalements?dossier=${reservation.id}`}>{t('litige.conversation')}</Link>
        </p>
      </Section>
      {(['client', 'loueur'] as const).map((role) => (
        <Partie key={role} role={role} partie={litige[role]} lever={setALever} />
      ))}
      {litige.etatsDesLieux.map((etat) => (
        <EtatDesLieux key={etat.type} etat={etat} />
      ))}
      <div className="actions collees">
        <button type="button" className="bouton danger" onClick={() => setFenetre('sanction')}>
          {t('litige.sanctionner')}
        </button>
        {ouvert && (
          <>
            <button type="button" className="bouton" onClick={() => setFenetre('message')}>
              {t('litige.ecrire')}
            </button>
            <button type="button" className="bouton ok" onClick={() => setFenetre('cloture')}>
              {t('litige.clore')}
            </button>
          </>
        )}
      </div>
      {fenetre === 'message' && <Ecrire id={litige.id} fermer={fermer} />}
      {fenetre === 'cloture' && <Clore id={litige.id} fermer={fermer} />}
      {fenetre === 'sanction' && <Sanctionner litige={litige} fermer={fermer} />}
      {aLever && (
        <Decision
          domaine="disputes"
          // Une sanction se lève dans le litige où elle a été décidée.
          id={aLever.litigeId}
          proposition={{
            titre: t('litige.lever'),
            texte: t(estAutomatique(aLever) ? 'litige.retablirTexte' : 'litige.leverTexte'),
            fait: t('litige.levee'),
            ton: 'ok',
            action: `sanctions/${aLever.id}/lift`,
            motif: 'interne',
          }}
          fermer={() => setALever(null)}
        />
      )}
    </article>
  );
}

/** Coordonnées et passé : une récidive se voit d'un coup d'œil. */
function Partie({
  role,
  partie: { nom, telephone, nbLitiges, avertissements, avertissementsMax, sanctions },
  lever,
}: {
  role: 'client' | 'loueur';
  partie: ReponseDetailLitige['client'];
  lever: (sanction: ReponseSanction) => void;
}) {
  const { t } = useTranslation();
  const etat = ({ active, leveeLe }: ReponseSanction) =>
    active ? 'active' : leveeLe ? 'levee' : 'finie';
  return (
    <Section titre={t(`litige.auteurs.${role}`)}>
      <Informations
        lignes={[
          [t('litige.nom'), nom],
          [t('litige.telephone'), telephone],
          [t('litige.nbLitiges'), nbLitiges],
          [t('litige.nbSanctions'), sanctions.length],
          [
            t('litige.avertissements'),
            t('litige.avertissementsSur', { nombre: avertissements, max: avertissementsMax }),
          ],
        ]}
      />
      {sanctions.length > 0 && (
        <ol className="historique">
          {sanctions.map((sanction) => (
            <li key={sanction.id}>
              <b>{t(`litige.types.${sanction.type}`)}</b>{' '}
              <Badge ton={sanction.active ? 'rouge' : 'gris'}>
                {t(`litige.etats.${etat(sanction)}`)}
              </Badge>
              <small>
                {formaterInstant(sanction.creeeLe)}
                {sanction.finLe &&
                  ` · ${t('litige.jusquau', { date: formaterInstant(sanction.finLe) })}`}
                {sanction.active && estAutomatique(sanction) && ` · ${t('litige.sansFin')}`}
              </small>
              <p>{sanction.motif}</p>
              {sanction.locationsRestantes !== null && (
                <p className="discret">
                  {t('litige.retrait', { count: sanction.locationsRestantes })}
                </p>
              )}
              {sanction.active && (
                <button type="button" className="bouton" onClick={() => lever(sanction)}>
                  {t('litige.lever')}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

type Erreurs = Record<string, string | undefined>;

/** Première erreur de chaque champ, d'après le schéma de l'API. */
const lireErreurs = (issues: { path: PropertyKey[]; message: string }[]): Erreurs =>
  Object.fromEntries(issues.toReversed().map(({ path, message }) => [String(path[0]), message]));

interface Saisie {
  id: string;
  fermer: () => void;
}

function useEnvoi({ id, fermer }: Saisie, fait: string) {
  const decision = useDecision('disputes', id);
  const [erreurs, setErreurs] = useState<Erreurs>({});
  return {
    erreurs,
    enCours: decision.isPending,
    erreur: decision.error,
    envoyer(
      action: string,
      lu: {
        success: boolean;
        data?: object;
        error?: { issues: Parameters<typeof lireErreurs>[0] };
      },
    ) {
      setErreurs(lu.error ? lireErreurs(lu.error.issues) : {});
      if (!lu.data) return;
      decision.mutate(
        { action, corps: lu.data },
        {
          onSuccess: () => {
            annoncer(fait);
            fermer();
          },
        },
      );
    },
  };
}

function Ecrire(props: Saisie) {
  const { t } = useTranslation();
  const { erreurs, envoyer, ...etat } = useEnvoi(props, t('litige.envoye'));
  return (
    <Fenetre
      titre={t('litige.ecrire')}
      texte={t('litige.ecrireTexte')}
      valider={t('litige.envoyer')}
      {...etat}
      envoyer={(champs) =>
        envoyer('messages', schemaMessageLitige.safeParse({ texte: champs.get('texte') }))
      }
      fermer={props.fermer}
    >
      <Texte nom="texte" libelle={t('litige.message')} erreur={erreurs.texte} max={2000} />
    </Fenetre>
  );
}

function Clore(props: Saisie) {
  const { t } = useTranslation();
  const { erreurs, envoyer, ...etat } = useEnvoi(props, t('litige.clos'));
  return (
    <Fenetre
      titre={t('litige.clore')}
      texte={t('litige.cloreTexte')}
      valider={t('litige.clore')}
      ton="ok"
      {...etat}
      envoyer={(champs) =>
        envoyer(
          'close',
          schemaClotureLitige.safeParse({
            issue: champs.get('issue'),
            conclusion: champs.get('conclusion'),
          }),
        )
      }
      fermer={props.fermer}
    >
      <Choix nom="issue" libelle={t('litige.issue')} erreur={erreurs.issue}>
        {Object.values(IssueLitige).map((issue) => (
          <option key={issue} value={issue}>
            {t(`litige.issues.${issue}`)}
          </option>
        ))}
      </Choix>
      <Texte
        nom="conclusion"
        libelle={t('litige.conclusion')}
        aide={t('decision.motifParties')}
        erreur={erreurs.conclusion}
        max={500}
      />
    </Fenetre>
  );
}

function Sanctionner({ litige, fermer }: { litige: ReponseDetailLitige; fermer: () => void }) {
  const { t } = useTranslation();
  const { erreurs, envoyer, ...etat } = useEnvoi(
    { id: litige.id, fermer },
    t('litige.sanctionPrononcee'),
  );
  const [type, setType] = useState('');
  const [role, setRole] = useState<'client' | 'loueur' | null>(null);
  const personne = role && litige[role];
  const suspendra =
    type === TypeSanction.AVERTISSEMENT &&
    personne &&
    personne.avertissements + 1 >= personne.avertissementsMax &&
    // Déjà bloqué sans limite de durée : rien de plus.
    !personne.sanctions.some(
      ({ active, finLe, type }) => active && !finLe && type !== TypeSanction.AVERTISSEMENT,
    );
  return (
    <Fenetre
      titre={t('litige.sanctionner')}
      texte={t('litige.sanctionnerTexte')}
      valider={t('litige.sanctionner')}
      ton="danger"
      {...etat}
      envoyer={(champs) => {
        const jours = String(champs.get('jours') ?? '').trim();
        envoyer(
          'sanctions',
          schemaSanction.safeParse({
            partie: champs.get('partie'),
            type: champs.get('type'),
            jours: jours === '' ? undefined : Number(jours),
            motif: champs.get('motif'),
          }),
        );
      }}
      fermer={fermer}
    >
      <Choix
        nom="partie"
        libelle={t('litige.personne')}
        erreur={erreurs.partie}
        changer={(valeur) => setRole(valeur as 'client' | 'loueur')}
      >
        {(['client', 'loueur'] as const).map((valeur) => (
          <option key={valeur} value={valeur}>
            {t(`litige.auteurs.${valeur}`)} · {litige[valeur].nom}
          </option>
        ))}
      </Choix>
      <Choix nom="type" libelle={t('litige.sanction')} erreur={erreurs.type} changer={setType}>
        {Object.values(TypeSanction).map((valeur) => (
          <option key={valeur} value={valeur}>
            {t(`litige.types.${valeur}`)}
          </option>
        ))}
      </Choix>
      {type !== '' && <p className="discret">{t(`litige.effets.${type as TypeSanction}`)}</p>}
      {suspendra && (
        <Bandeau ton="rouge">
          {t('litige.seuilAtteint', { nom: personne.nom, max: personne.avertissements + 1 })}
        </Bandeau>
      )}
      {type === TypeSanction.SUSPENSION && (
        <Champ
          nom="jours"
          libelle={t('litige.jours')}
          aide={t('litige.joursAide', { max: JOURS_SUSPENSION_MAX })}
          erreur={erreurs.jours}
          inputMode="numeric"
          autoComplete="off"
          maxLength={3}
          defaultValue="30"
        />
      )}
      <Texte
        nom="motif"
        libelle={t('decision.motif')}
        aide={t('litige.motifSanction')}
        erreur={erreurs.motif}
        max={500}
      />
    </Fenetre>
  );
}

/** Liste sans choix par défaut : rien ne se décide par oubli. */
function Choix({
  nom,
  libelle,
  erreur,
  changer,
  children,
}: {
  nom: string;
  libelle: string;
  erreur?: string;
  changer?: (valeur: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="champ">
      <label htmlFor={nom}>{libelle}</label>
      <select
        id={nom}
        name={nom}
        defaultValue=""
        aria-invalid={!!erreur}
        aria-describedby={erreur ? `${nom}-erreur` : undefined}
        onChange={({ target }) => changer?.(target.value)}
      >
        <option value="" disabled>
          {t('litige.choisir')}
        </option>
        {children}
      </select>
      {erreur && (
        <p id={`${nom}-erreur`} className="champ-erreur">
          {erreur}
        </p>
      )}
    </div>
  );
}

function Texte({
  nom,
  libelle,
  aide,
  erreur,
  max,
}: {
  nom: string;
  libelle: string;
  aide?: string;
  erreur?: string;
  max: number;
}) {
  const decrit = [aide && `${nom}-aide`, erreur && `${nom}-erreur`].filter(Boolean).join(' ');
  return (
    <div className="champ">
      <label htmlFor={nom}>{libelle}</label>
      <textarea
        id={nom}
        name={nom}
        rows={4}
        maxLength={max}
        aria-invalid={!!erreur}
        aria-describedby={decrit || undefined}
      />
      {aide && (
        <p id={`${nom}-aide`} className="discret">
          {aide}
        </p>
      )}
      {erreur && (
        <p id={`${nom}-erreur`} className="champ-erreur">
          {erreur}
        </p>
      )}
    </div>
  );
}
