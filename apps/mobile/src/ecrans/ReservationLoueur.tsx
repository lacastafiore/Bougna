import {
  type ReponseReservation,
  schemaAnnulationLoueur,
  schemaEtatDesLieux,
  schemaRefusReservation,
} from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { useAvisClient } from '@/api/avis';
import { useAgirReservation, useProposables } from '@/api/loueur';
import { useConfig } from '@/api/requetes';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes, Ligne } from '@/composants/Carte';
import { Champ } from '@/composants/Champ';
import { Moyenne } from '@/composants/Etoiles';
import { Feuille } from '@/composants/Feuille';
import { Photo } from '@/composants/Photo';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { lireNombre } from '@/outils/annonce';
import { formaterInstant } from '@/outils/dates';
import { type Niveau, NIVEAUX, trouverEtat } from '@/outils/etat';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';
import { nommerJours } from '@/outils/messages';
import { formaterMontant } from '@/outils/montants';
import {
  estSansSuite,
  netLoueur,
  remise,
  tempsRestant,
  TONS_RESERVATION,
} from '@/outils/reservation';
import { AbsenceLoueur, SignalerAbsence } from './Absence';
import { AvisPublic, CarteAvis, ListeAvis } from './Avis';
import { BoutonMessages } from './BoutonMessages';
import { ChoixVehicule } from './ChoixVehicule';
import { CarteEtats } from './Etat';
import { CarteLitige } from './Litige';
import { PhotosEtat } from './PhotosEtat';
import { LiensRemplacement } from './Remplacement';

type Fenetre = 'refuse' | 'cancel' | 'checkout' | 'avis' | 'absence' | 'absenceOuAnnuler';

/** LOU-04 : une demande ou une location, vue par le loueur. */
export function ReservationLoueur({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const [fenetre, setFenetre] = useState<Fenetre | null>(null);
  const { vehicule, contact } = r;
  const { telephone } = contact;
  const absenceSignalable = r.absenceDes !== null && new Date() >= new Date(r.absenceDes);
  return (
    <DeuxColonnes
      principale={
        <>
          <Suivi reservation={r} onOuvrir={setFenetre} />
          <CarteAvis reservation={r} />
          <Carte titre={`${vehicule.marque} ${vehicule.modele} ${vehicule.annee}`}>
            <Photo
              adresse={vehicule.miniature}
              style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }}
            />
            <Ligne
              icone="calendrier"
              libelle={t('reservation.depart')}
              valeur={formaterInstant(r.debut)}
            />
            <Ligne
              icone="calendrier"
              libelle={t('reservation.retour')}
              valeur={formaterInstant(r.fin)}
            />
            <Ligne
              icone="lieu"
              libelle={t('reservation.lieu')}
              valeur={[r.adresse, r.lieuPrise].filter(Boolean).join(', ')}
            />
            {r.immatriculation !== null && (
              <Ligne
                icone="voiture"
                libelle={t('reservation.immatriculation')}
                valeur={r.immatriculation}
              />
            )}
          </Carte>
          <CarteEtats reservation={r} />
          <CarteLitige reservation={r} />
        </>
      }
      laterale={
        <>
          <Carte titre={t('recues.client')}>
            <Texte variante="fort">{contact.nom}</Texte>
            {r.noteClient && (
              <>
                <Moyenne {...r.noteClient} />
                <Bouton
                  genre="lien"
                  titre={t('avis.lireClient')}
                  onPress={() => setFenetre('avis')}
                />
              </>
            )}
            <BoutonMessages reservation={r} />
            {telephone ? (
              <Bouton
                genre="secondaire"
                icone="telephone"
                titre={t('reservation.appeler', { telephone })}
                onPress={() => void Linking.openURL(`tel:${telephone}`)}
              />
            ) : (
              !estSansSuite(r.statut) && <Texte variante="petit">{t('recues.coordonnees')}</Texte>
            )}
          </Carte>
          <Revenu reservation={r} />
          {r.statut === 'CONFIRMEE' && (
            <Carte>
              <Texte>{t('recues.annulation')}</Texte>
              <Bouton
                genre="secondaire"
                titre={t('recues.annuler')}
                // Client absent : le signaler évite au loueur la pénalité d'une annulation.
                onPress={() => setFenetre(absenceSignalable ? 'absenceOuAnnuler' : 'cancel')}
              />
            </Carte>
          )}
          {(fenetre === 'refuse' || fenetre === 'cancel') && (
            <Motiver reservation={r} action={fenetre} onFermer={() => setFenetre(null)} />
          )}
          {(fenetre === 'absence' || fenetre === 'absenceOuAnnuler') && (
            <SignalerAbsence
              id={r.id}
              onFermer={() => setFenetre(null)}
              onAnnuler={fenetre === 'absenceOuAnnuler' ? () => setFenetre('cancel') : undefined}
            />
          )}
          {fenetre === 'avis' && <AvisClient id={r.id} onFermer={() => setFenetre(null)} />}
          {fenetre === 'checkout' && <Retour reservation={r} onFermer={() => setFenetre(null)} />}
        </>
      }
    />
  );
}

/** Ce que d'autres loueurs disent du client, avant d'accepter. */
function AvisClient({ id, onFermer }: { id: string; onFermer: () => void }) {
  const { t } = useTranslation();
  const requete = useAvisClient(id);
  return (
    <Feuille titre={t('avis.duClient')} onFermer={onFermer}>
      <ListeAvis
        requete={requete}
        vide={<Texte>{t('avis.aucunClient')}</Texte>}
        rendre={(avis) => <AvisPublic avis={avis} />}
      />
    </Feuille>
  );
}

function Suivi({
  reservation: r,
  onOuvrir,
}: {
  reservation: ReponseReservation;
  onOuvrir: (fenetre: Fenetre) => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const accord = useAgirReservation(r.id);
  const maintenant = new Date();
  const etatRemise = remise(r, maintenant);
  const correction = trouverEtat(r, 'DEPART')?.demandeCorrection;
  const duree = r.reponseLoueurAvant && tempsRestant(r.reponseLoueurAvant, maintenant);
  return (
    <Carte>
      <Badge ton={TONS_RESERVATION[r.statut]} texte={t(`recues.statuts.${r.statut}`)} />
      <Texte variante="petit">{t('reservation.reference', { reference: r.reference })}</Texte>
      <Texte>{t(`recues.explications.${r.statut}`)}</Texte>
      {r.motifAnnulation !== null && (
        <Texte>{t('reservation.motif', { motif: r.motifAnnulation })}</Texte>
      )}
      <LiensRemplacement reservation={r} />
      {r.statut === 'EN_ATTENTE_LOUEUR' && r.reponseLoueurAvant && (
        <>
          <Bandeau ton="attention">
            {duree
              ? t('recues.avant', { date: formaterInstant(r.reponseLoueurAvant), duree })
              : t('recues.delaiFini')}
          </Bandeau>
          {duree && (
            <>
              <Bouton
                titre={t('recues.accepter')}
                enCours={accord.isPending}
                onPress={() =>
                  accord.mutate(
                    { action: 'accept' },
                    { onSuccess: () => annoncer(t('recues.acceptee')) },
                  )
                }
              />
              <Bouton
                genre="secondaire"
                titre={t('recues.refuser')}
                desactive={accord.isPending}
                onPress={() => onOuvrir('refuse')}
              />
            </>
          )}
        </>
      )}
      <BandeauErreur erreur={accord.error} />
      {etatRemise === 'a_confirmer' && (
        <>
          {correction ? (
            <Bandeau ton="attention" titre={t('etat.correctionDemandee')}>
              {correction}
            </Bandeau>
          ) : (
            <Bandeau ton="attention">{t('recues.departAide')}</Bandeau>
          )}
          <Bouton
            titre={t('recues.depart')}
            onPress={() =>
              router.push({ pathname: '/reservations/[id]/etat', params: { id: r.id } })
            }
          />
        </>
      )}
      <AbsenceLoueur reservation={r} onSignaler={() => onOuvrir('absence')} />
      {etatRemise === 'confirmee' && <Bandeau ton="attention">{t('recues.departFait')}</Bandeau>}
      {r.statut === 'EN_COURS' && (
        <Bouton titre={t('recues.retour')} onPress={() => onOuvrir('checkout')} />
      )}
    </Carte>
  );
}

/** Montants figés sur la réservation : rien n'est calculé ici, hormis le choix du net. */
function Revenu({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const sansSuite = estSansSuite(r.statut);
  const partielle = sansSuite && r.partLoueurAnnulation !== null && r.partLoueurAnnulation > 0;
  const lignes: [string, number][] = [
    [`${t('recues.prixClient')} · ${nommerJours(r.nbJours)}`, r.montantTotal],
    ...(r.montantRembourse
      ? [
          [t('recues.rembourse', { pct: r.remboursementPct ?? 0 }), -r.montantRembourse] as [
            string,
            number,
          ],
        ]
      : []),
    ...(r.montantCommission === null || (sansSuite && !partielle)
      ? []
      : [[t('recues.commission'), -r.montantCommission] as [string, number]]),
  ];
  return (
    <Carte titre={t(partielle ? 'recues.revenuAnnulation' : 'recues.revenu')}>
      {lignes.map(([libelle, montant]) => (
        <View key={libelle} style={styles.ligne}>
          <Texte style={{ flexShrink: 1 }}>{libelle}</Texte>
          <Texte couleur="encre900">{formaterMontant(montant)}</Texte>
        </View>
      ))}
      <View style={[styles.ligne, styles.total]}>
        <Texte variante="fort">{t('recues.net')}</Texte>
        <Texte variante="sousTitre" accessibilityRole="none">
          {formaterMontant(netLoueur(r))}
        </Texte>
      </View>
      {partielle && r.montantLoueur !== null && (
        <Texte variante="petit">
          {t('recues.prevu', { montant: formaterMontant(r.montantLoueur) })}
        </Texte>
      )}
      {r.caution > 0 && !sansSuite && (
        <Bandeau
          ton="attention"
          titre={t('recues.caution', { montant: formaterMontant(r.caution) })}
        >
          {t('recues.cautionTexte')}
        </Bandeau>
      )}
    </Carte>
  );
}

const TEXTES_MOTIF = {
  refuse: {
    titre: 'recues.refuserTitre',
    valider: 'recues.confirmerRefus',
    proposer: 'proposition.refuser',
    fait: 'recues.refusee',
    fermer: 'commun.fermer',
  },
  cancel: {
    titre: 'recues.annulerTitre',
    valider: 'reservation.confirmerAnnulation',
    proposer: 'proposition.annuler',
    fait: 'recues.annulee',
    fermer: 'recues.garder',
  },
} as const;

/** Refus d'une demande ou annulation : le client lit le motif (10.4). */
function Motiver({
  reservation: { id, montantTotal },
  action,
  onFermer,
}: {
  reservation: ReponseReservation;
  action: 'refuse' | 'cancel';
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const { data: regles } = useConfig();
  const decision = useAgirReservation(id);
  const { data: proposables } = useProposables(id);
  const [choix, setChoix] = useState<string>();
  // Pris depuis qu'il a été coché, un véhicule quitte la liste : il ne compte plus.
  const propose = proposables?.find((vehicule) => vehicule.id === choix)?.id;
  const formulaire = useFormulaire({ motif: '' });
  const textes = TEXTES_MOTIF[action];
  const valider = () => {
    const corps = formulaire.valider(
      action === 'refuse' ? schemaRefusReservation : schemaAnnulationLoueur,
    );
    if (!corps) return;
    decision.mutate(
      { action, ...corps, vehiculeProposeId: propose },
      {
        onSuccess: () => {
          annoncer(t(textes.fait));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t(textes.titre)}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={decision.error} />
          <Bouton
            genre="danger"
            titre={t(propose ? textes.proposer : textes.valider)}
            enCours={decision.isPending}
            onPress={valider}
          />
          <Bouton genre="lien" titre={t(textes.fermer)} onPress={onFermer} />
        </>
      }
    >
      <Bandeau ton="attention">
        {action === 'refuse' || !regles
          ? t('recues.refuserTexte')
          : t('recues.annulerTexte', { nombre: regles.annulationsAvantSuspension })}
      </Bandeau>
      <Champ
        libelle={t('recues.motif')}
        value={formulaire.valeurs.motif}
        onChangeText={(motif) => formulaire.changer('motif', motif)}
        erreur={formulaire.erreurs.motif}
        maxLength={500}
        multiline
      />
      {proposables && proposables.length > 0 && (
        <View style={{ gap: espaces.s }} accessibilityRole="radiogroup">
          <Texte variante="fort">{t('proposition.titre')}</Texte>
          <Texte variante="petit">{t('proposition.texte')}</Texte>
          {proposables.map((vehicule) => (
            <ChoixVehicule
              key={vehicule.id}
              vehicule={vehicule}
              choisi={propose === vehicule.id}
              onPress={() => setChoix(propose === vehicule.id ? undefined : vehicule.id)}
            >
              <Texte variante="petit">
                {t('proposition.prix', { montant: formaterMontant(vehicule.montantTotal) })}
              </Texte>
            </ChoixVehicule>
          ))}
          {propose !== undefined && (
            <Bandeau ton="attention">
              {t('proposition.engagement', { montant: formaterMontant(montantTotal) })}
            </Bandeau>
          )}
        </View>
      )}
    </Feuille>
  );
}

/** US-LOU-05 : relevé et photos facultatifs, à comparer avec le départ. */
function Retour({
  reservation,
  onFermer,
}: {
  reservation: ReponseReservation;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const confirmation = useAgirReservation(reservation.id);
  const depart = trouverEtat(reservation, 'DEPART');
  const formulaire = useFormulaire({
    kilometrage: '',
    niveau: undefined as Niveau | undefined,
    remarques: '',
  });
  const { valeurs, erreurs, changer } = formulaire;
  const valider = () => {
    const etat = formulaire.valider(schemaEtatDesLieux, {
      kilometrage: lireNombre(valeurs.kilometrage) ?? undefined,
      niveauCarburant: valeurs.niveau === undefined ? undefined : Number(valeurs.niveau),
      remarques: valeurs.remarques.trim() || undefined,
    });
    if (!etat) return;
    confirmation.mutate(
      { action: 'checkout', etat },
      {
        onSuccess: () => {
          annoncer(t('recues.retourEnvoye'));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t('recues.retourTitre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={confirmation.error} />
          <Bouton titre={t('recues.retour')} enCours={confirmation.isPending} onPress={valider} />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Bandeau ton="attention">{t('recues.retourTexte')}</Bandeau>
      {depart && depart.kilometrage !== null && depart.niveauCarburant !== null && (
        <Texte>
          {t('recues.rappelDepart', {
            nombre: depart.kilometrage.toLocaleString('fr-FR'),
            pct: depart.niveauCarburant,
          })}
        </Texte>
      )}
      <Champ
        libelle={t('recues.kilometrage')}
        value={valeurs.kilometrage}
        onChangeText={(valeur) => changer('kilometrage', valeur)}
        erreur={erreurs.kilometrage}
        inputMode="numeric"
        maxLength={9}
      />
      <Puces
        effacable
        titre={t('recues.carburant')}
        options={NIVEAUX.map((valeur) => ({ valeur, libelle: t(`recues.niveaux.${valeur}`) }))}
        valeur={valeurs.niveau}
        onChange={(niveau) => changer('niveau', niveau)}
      />
      <PhotosEtat reservation={reservation} type="RETOUR" modifiable />
      <Champ
        libelle={t('recues.remarques')}
        value={valeurs.remarques}
        onChangeText={(valeur) => changer('remarques', valeur)}
        erreur={erreurs.remarques}
        maxLength={1000}
        multiline
      />
    </Feuille>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: espaces.m,
  },
  total: { paddingTop: espaces.s, borderTopWidth: 1, borderTopColor: couleurs.trait },
});
