import {
  type AvisDonne,
  type AvisRecu,
  COMMENTAIRE_AVIS_MAX,
  type ReponseAvisPublic,
  type ReponseReservation,
  schemaAvis,
  schemaAvisClient,
  schemaReponseAvis,
} from '@bougna/shared';
import { couleurs, espaces, rayons } from '@bougna/ui';
import { Fragment, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useDonnerAvis, useRepondreAvis } from '@/api/avis';
import { useConfig } from '@/api/requetes';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Champ } from '@/composants/Champ';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { ChoixNote, LigneNote } from '@/composants/Etoiles';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { formaterInstant, formaterMois, formaterMoment, jourLocal } from '@/outils/dates';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

type Vue = ReponseReservation['vuePar'];

/** Sur la réservation : donner son avis, le suivre, lire celui de l'autre et y répondre. */
export function CarteAvis({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const { jusquAu, autreDonne, donne, recu } = r.avis;
  if (!r.avisPossible && !donne && !recu) return null;
  return (
    <Carte titre={t('avis.titre')}>
      {r.avisPossible && (
        <>
          <Texte>{t(`avis.question.${r.vuePar}`)}</Texte>
          {autreDonne && <Bandeau ton="info">{t('avis.autreDonne')}</Bandeau>}
          {jusquAu !== null && (
            <Texte variante="petit">{t('avis.avant', { date: formaterInstant(jusquAu) })}</Texte>
          )}
          <Bouton titre={t('avis.laisser')} onPress={() => setOuvert(true)} />
        </>
      )}
      {donne && (
        <Donne
          avis={donne}
          vuePar={r.vuePar}
          attente={
            donne.visible
              ? null
              : autreDonne || jusquAu === null
                ? t('avis.bientotVisible')
                : t('avis.cache', { date: formaterInstant(jusquAu) })
          }
          onModifier={() => setOuvert(true)}
        />
      )}
      {recu && <Recu avis={recu} vuePar={r.vuePar} />}
      {ouvert && <FormulaireAvis reservation={r} onFermer={() => setOuvert(false)} />}
    </Carte>
  );
}

function Donne({
  avis,
  vuePar,
  attente,
  onModifier,
}: {
  avis: AvisDonne;
  vuePar: Vue;
  attente: string | null;
  onModifier: () => void;
}) {
  const { t } = useTranslation();
  const { commentaire, modifiableJusquAu, reponse } = avis;
  const modifiable = modifiableJusquAu !== null && new Date(modifiableJusquAu) > new Date();
  return (
    <View style={styles.bloc}>
      <Texte variante="fort">{t('avis.votreAvis')}</Texte>
      {avis.noteVehicule !== null && (
        <LigneNote libelle={t('avis.vehicule')} note={avis.noteVehicule} />
      )}
      <LigneNote
        libelle={t(vuePar === 'client' ? 'avis.loueur' : 'avis.client')}
        note={avis.note}
      />
      {commentaire && <TexteSuivi {...commentaire} />}
      {attente !== null && <Texte variante="petit">{attente}</Texte>}
      {modifiable && (
        <Bouton
          genre="secondaire"
          titre={t('avis.modifierAvant', { heure: formaterMoment(modifiableJusquAu) })}
          onPress={onModifier}
        />
      )}
      {reponse !== null && <Reponse titre={t('avis.reponseRecue')}>{reponse}</Reponse>}
    </View>
  );
}

/** Avis reçu, avec sa réponse : une seule est possible. */
function Recu({ avis, vuePar }: { avis: AvisRecu; vuePar: Vue }) {
  const { t } = useTranslation();
  return (
    <View style={styles.bloc}>
      <Texte variante="fort">{t('avis.avisRecu')}</Texte>
      <NotesRecues avis={avis} vuePar={vuePar} />
      <SuiteAvisRecu avis={avis} />
    </View>
  );
}

function NotesRecues({ avis, vuePar }: { avis: AvisRecu; vuePar: Vue }) {
  const { t } = useTranslation();
  return (
    <>
      <LigneNote
        libelle={t(vuePar === 'client' ? 'avis.vousClient' : 'avis.vousLoueur')}
        note={avis.note}
      />
      {avis.noteVehicule !== null && (
        <LigneNote libelle={t('avis.votreVehicule')} note={avis.noteVehicule} />
      )}
    </>
  );
}

function SuiteAvisRecu({ avis }: { avis: AvisRecu }) {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      {avis.commentaire !== null && <Texte couleur="encre900">{avis.commentaire}</Texte>}
      {avis.reponse ? (
        <View style={styles.reponse}>
          <Texte variante="fort">{t('avis.votreReponse')}</Texte>
          <TexteSuivi {...avis.reponse} reponse />
        </View>
      ) : (
        <Bouton genre="secondaire" titre={t('avis.repondre')} onPress={() => setOuvert(true)} />
      )}
      {ouvert && <FormulaireReponse avisId={avis.id} onFermer={() => setOuvert(false)} />}
    </>
  );
}

/** Texte et ce que Bougna en a fait. */
function TexteSuivi({
  texte,
  statut,
  motifRejet,
  reponse = false,
}: NonNullable<AvisDonne['commentaire']> & { reponse?: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <Texte couleur="encre900">{texte}</Texte>
      {statut === 'EN_ATTENTE' && <Bandeau ton="attente">{t('avis.enRelecture')}</Bandeau>}
      {statut === 'REJETE' && (
        <Bandeau ton="attention" titre={t('avis.rejete')}>
          {[
            t('avis.motif', { motif: motifRejet ?? '' }),
            ...(reponse ? [] : [t('avis.notesComptees')]),
          ].join('\n')}
        </Bandeau>
      )}
    </>
  );
}

function Reponse({ titre, children }: { titre: string; children: string }) {
  return (
    <View style={styles.reponse}>
      <Texte variante="fort">{titre}</Texte>
      <Texte couleur="encre900">{children}</Texte>
    </View>
  );
}

function FormulaireAvis({
  reservation: { id, vuePar, avis, vehicule, contact },
  onFermer,
}: {
  reservation: ReponseReservation;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const { data: regles } = useConfig();
  const envoi = useDonnerAvis(id);
  // Relu à chaque réponse du serveur, l'avis ne doit pas effacer la saisie en cours.
  const [donne] = useState(avis.donne);
  const formulaire = useFormulaire({
    note: donne?.note,
    noteVehicule: donne?.noteVehicule ?? undefined,
    commentaire: donne?.commentaire?.texte ?? '',
  });
  const { valeurs, erreurs, changer } = formulaire;
  const client = vuePar === 'client';
  const envoyer = () => {
    const saisie = formulaire.valider(client ? schemaAvisClient : schemaAvis);
    if (!saisie) return;
    envoi.mutate(
      { avis: saisie, modifier: donne !== null },
      {
        onSuccess: () => {
          annoncer(t(donne ? 'avis.corrige' : 'avis.envoye'));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t(donne ? 'avis.modifier' : 'avis.laisser')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={envoi.error} />
          {Object.keys(erreurs).length > 0 && (
            <Texte variante="petit" couleur="rouge700">
              {Object.values(erreurs)[0]}
            </Texte>
          )}
          <Bouton titre={t('avis.envoyer')} enCours={envoi.isPending} onPress={envoyer} />
        </>
      }
    >
      {client && (
        <ChoixNote
          libelle={t('avis.noterVehicule', { vehicule: `${vehicule.marque} ${vehicule.modele}` })}
          valeur={valeurs.noteVehicule}
          onChange={(note) => changer('noteVehicule', note)}
          erreur={erreurs.noteVehicule}
        />
      )}
      <ChoixNote
        libelle={t(client ? 'avis.noterLoueur' : 'avis.noterClient', { nom: contact.nom })}
        valeur={valeurs.note}
        onChange={(note) => changer('note', note)}
        erreur={erreurs.note}
      />
      <Champ
        libelle={t('avis.commentaire')}
        aide={t('avis.commentaireAide')}
        value={valeurs.commentaire}
        onChangeText={(texte) => changer('commentaire', texte)}
        erreur={erreurs.commentaire}
        maxLength={COMMENTAIRE_AVIS_MAX}
        multiline
      />
      <Bandeau ton="info">
        {[
          t(client ? 'avis.luParTous' : 'avis.luParLoueurs'),
          ...(regles && !donne
            ? [t('avis.correction', { minutes: regles.avisModificationMinutes })]
            : []),
        ].join(' ')}
      </Bandeau>
    </Feuille>
  );
}

function FormulaireReponse({ avisId, onFermer }: { avisId: string; onFermer: () => void }) {
  const { t } = useTranslation();
  const envoi = useRepondreAvis();
  const formulaire = useFormulaire({ texte: '' });
  const envoyer = () => {
    const saisie = formulaire.valider(schemaReponseAvis);
    if (!saisie) return;
    envoi.mutate(
      { id: avisId, ...saisie },
      {
        onSuccess: () => {
          annoncer(t('avis.reponseEnvoyee'));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t('avis.repondre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={envoi.error} />
          <Bouton titre={t('avis.envoyerReponse')} enCours={envoi.isPending} onPress={envoyer} />
        </>
      }
    >
      <Bandeau ton="attention">{t('avis.reponseUnique')}</Bandeau>
      <Champ
        libelle={t('avis.votreReponse')}
        value={formulaire.valeurs.texte}
        onChangeText={(texte) => formulaire.changer('texte', texte)}
        erreur={formulaire.erreurs.texte}
        maxLength={COMMENTAIRE_AVIS_MAX}
        multiline
      />
    </Feuille>
  );
}

/** Ce que la liste utilise d'une requête paginée. */
interface RequeteAvis<T> {
  data: { pages: { data: T[] }[] } | undefined;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
  refetch: () => unknown;
}

/** Avis placés dans une page : la suite se charge avec un bouton. */
export function ListeAvis<T extends { id: string }>({
  requete,
  vide,
  rendre,
}: {
  requete: RequeteAvis<T>;
  vide: ReactNode;
  rendre: (avis: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const { data, error, hasNextPage, isFetchingNextPage } = requete;
  if (!data) {
    return error ? (
      <EtatErreur erreur={error} reessayer={() => void requete.refetch()} />
    ) : (
      <Squelette hauteurs={[70, 70]} />
    );
  }
  // Un avis publié entre deux pages décale la suite : pas de doublon.
  const avis = [...new Map(data.pages.flatMap((page) => page.data).map((a) => [a.id, a])).values()];
  if (avis.length === 0) return vide;
  return (
    <>
      {avis.map((a) => (
        <Fragment key={a.id}>{rendre(a)}</Fragment>
      ))}
      <BandeauErreur erreur={error} />
      {hasNextPage && (
        <Bouton
          genre="lien"
          titre={t('commun.chargerPlus')}
          enCours={isFetchingNextPage}
          onPress={() => void requete.fetchNextPage()}
        />
      )}
    </>
  );
}

function Auteur({ nom, date }: { nom: string | null; date: string }) {
  const { t } = useTranslation();
  return (
    <View>
      <Texte variante="fort">{nom ?? t('avis.ancienMembre')}</Texte>
      <Texte variante="petit">{formaterMois(jourLocal(date).slice(0, 7))}</Texte>
    </View>
  );
}

/** Avis d'un véhicule, ou d'un client lu par un loueur. */
export function AvisPublic({ avis }: { avis: ReponseAvisPublic }) {
  const { t } = useTranslation();
  const duVehicule = avis.noteVehicule !== null;
  return (
    <View style={styles.bloc}>
      <Auteur nom={avis.auteur} date={avis.date} />
      {avis.noteVehicule !== null && (
        <LigneNote libelle={t('avis.vehicule')} note={avis.noteVehicule} />
      )}
      <LigneNote libelle={t(duVehicule ? 'avis.loueur' : 'avis.client')} note={avis.note} />
      {avis.commentaire !== null && <Texte couleur="encre900">{avis.commentaire}</Texte>}
      {avis.reponse !== null && (
        <Reponse titre={t(duVehicule ? 'avis.reponseLoueur' : 'avis.reponseClient')}>
          {avis.reponse}
        </Reponse>
      )}
    </View>
  );
}

/** Avis reçu, dans le profil. */
export function AvisDuProfil({
  avis,
  vuePar,
}: {
  avis: AvisRecu & { auteur: string | null; vehicule: string };
  vuePar: Vue;
}) {
  return (
    <Carte titre={avis.vehicule}>
      <Auteur nom={avis.auteur} date={avis.date} />
      <NotesRecues avis={avis} vuePar={vuePar} />
      <SuiteAvisRecu avis={avis} />
    </Carte>
  );
}

const styles = StyleSheet.create({
  bloc: {
    gap: espaces.s,
    paddingTop: espaces.m,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
  reponse: {
    gap: espaces.xs,
    padding: espaces.m,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.papier,
  },
});
