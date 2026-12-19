import {
  type ReponseReservation,
  schemaAnnulationLoueur,
  schemaEtatDesLieux,
  schemaRefusReservation,
} from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import { useAgirReservation } from '@/api/loueur';
import { useConfig } from '@/api/requetes';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, DeuxColonnes, Ligne } from '@/composants/Carte';
import { Champ } from '@/composants/Champ';
import { Feuille } from '@/composants/Feuille';
import { Photo } from '@/composants/Photo';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { lireNombre } from '@/outils/annonce';
import { formaterInstant } from '@/outils/dates';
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

type Fenetre = 'refuse' | 'cancel' | 'checkin' | 'checkout';

/** LOU-04 : une demande ou une location, vue par le loueur. */
export function ReservationLoueur({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const [fenetre, setFenetre] = useState<Fenetre | null>(null);
  const { vehicule, contact } = r;
  const { telephone } = contact;
  const releves = r.etatsDesLieux.filter(({ confirmeLoueurLe }) => confirmeLoueurLe !== null);
  return (
    <DeuxColonnes
      principale={
        <>
          <Suivi reservation={r} onOuvrir={setFenetre} />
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
          {releves.length > 0 && (
            <Carte titre={t('recues.releve')}>
              {releves.map(({ type, kilometrage, niveauCarburant, remarques }) => (
                <Ligne
                  key={type}
                  libelle={t(`recues.etats.${type}`)}
                  valeur={
                    [
                      kilometrage !== null &&
                        t('recues.km', { nombre: kilometrage.toLocaleString('fr-FR') }),
                      niveauCarburant !== null && t('recues.pct', { pct: niveauCarburant }),
                      remarques,
                    ]
                      .filter(Boolean)
                      .join(' · ') || t('recues.nonReleve')
                  }
                />
              ))}
            </Carte>
          )}
        </>
      }
      laterale={
        <>
          <Carte titre={t('recues.client')}>
            <Texte variante="fort">{contact.nom}</Texte>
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
                onPress={() => setFenetre('cancel')}
              />
            </Carte>
          )}
          {(fenetre === 'refuse' || fenetre === 'cancel') && (
            <Motiver id={r.id} action={fenetre} onFermer={() => setFenetre(null)} />
          )}
          {(fenetre === 'checkin' || fenetre === 'checkout') && (
            <EtatVehicule id={r.id} action={fenetre} onFermer={() => setFenetre(null)} />
          )}
        </>
      }
    />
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
  const accord = useAgirReservation(r.id);
  const maintenant = new Date();
  const etatRemise = remise(r, maintenant);
  const clientPret = r.etatsDesLieux.some(
    ({ type, confirmeClientLe }) => type === 'DEPART' && confirmeClientLe !== null,
  );
  const duree = r.reponseLoueurAvant && tempsRestant(r.reponseLoueurAvant, maintenant);
  return (
    <Carte>
      <Badge ton={TONS_RESERVATION[r.statut]} texte={t(`recues.statuts.${r.statut}`)} />
      <Texte variante="petit">{t('reservation.reference', { reference: r.reference })}</Texte>
      <Texte>{t(`recues.explications.${r.statut}`)}</Texte>
      {r.motifAnnulation !== null && (
        <Texte>{t('reservation.motif', { motif: r.motifAnnulation })}</Texte>
      )}
      {r.statut === 'EN_ATTENTE_LOUEUR' && r.reponseLoueurAvant && (
        <>
          <Bandeau ton="attente">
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
          {clientPret && <Bandeau ton="info">{t('recues.departClient')}</Bandeau>}
          <Bouton titre={t('recues.depart')} onPress={() => onOuvrir('checkin')} />
        </>
      )}
      {etatRemise === 'confirmee' && <Bandeau ton="info">{t('recues.departFait')}</Bandeau>}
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
        <Texte variante="petit">
          {t('recues.caution', { montant: formaterMontant(r.caution) })}
        </Texte>
      )}
    </Carte>
  );
}

const TEXTES_MOTIF = {
  refuse: {
    titre: 'recues.refuserTitre',
    valider: 'recues.confirmerRefus',
    fait: 'recues.refusee',
    fermer: 'commun.fermer',
  },
  cancel: {
    titre: 'recues.annulerTitre',
    valider: 'reservation.confirmerAnnulation',
    fait: 'recues.annulee',
    fermer: 'recues.garder',
  },
} as const;

/** Refus d'une demande ou annulation : le client lit le motif (10.4). */
function Motiver({
  id,
  action,
  onFermer,
}: {
  id: string;
  action: 'refuse' | 'cancel';
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const { data: regles } = useConfig();
  const decision = useAgirReservation(id);
  const formulaire = useFormulaire({ motif: '' });
  const textes = TEXTES_MOTIF[action];
  const valider = () => {
    const corps = formulaire.valider(
      action === 'refuse' ? schemaRefusReservation : schemaAnnulationLoueur,
    );
    if (!corps) return;
    decision.mutate(
      { action, ...corps },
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
            titre={t(textes.valider)}
            enCours={decision.isPending}
            onPress={valider}
          />
          <Bouton genre="lien" titre={t(textes.fermer)} onPress={onFermer} />
        </>
      }
    >
      <Texte>
        {action === 'refuse' || !regles
          ? t('recues.refuserTexte')
          : t('recues.annulerTexte', { nombre: regles.annulationsAvantSuspension })}
      </Texte>
      <Champ
        libelle={t('recues.motif')}
        value={formulaire.valeurs.motif}
        onChangeText={(motif) => formulaire.changer('motif', motif)}
        erreur={formulaire.erreurs.motif}
        maxLength={500}
        multiline
      />
    </Feuille>
  );
}

const NIVEAUX = ['0', '25', '50', '75', '100'] as const;

const TEXTES_ETAT = {
  checkin: {
    titre: 'recues.departTitre',
    texte: 'recues.departTexte',
    valider: 'recues.depart',
    fait: 'recues.departEnvoye',
  },
  checkout: {
    titre: 'recues.retourTitre',
    texte: 'recues.retourTexte',
    valider: 'recues.retour',
    fait: 'recues.retourEnvoye',
  },
} as const;

/** US-LOU-05 : remise et retour. Kilométrage et carburant facultatifs au MVP. */
function EtatVehicule({
  id,
  action,
  onFermer,
}: {
  id: string;
  action: 'checkin' | 'checkout';
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const confirmation = useAgirReservation(id);
  const formulaire = useFormulaire({
    kilometrage: '',
    niveau: undefined as (typeof NIVEAUX)[number] | undefined,
    remarques: '',
  });
  const { valeurs, erreurs, changer } = formulaire;
  const textes = TEXTES_ETAT[action];
  const valider = () => {
    const etat = formulaire.valider(schemaEtatDesLieux, {
      kilometrage: lireNombre(valeurs.kilometrage) ?? undefined,
      niveauCarburant: valeurs.niveau === undefined ? undefined : Number(valeurs.niveau),
      remarques: valeurs.remarques.trim() || undefined,
    });
    if (!etat) return;
    confirmation.mutate(
      { action, etat },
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
          <BandeauErreur erreur={confirmation.error} />
          <Bouton titre={t(textes.valider)} enCours={confirmation.isPending} onPress={valider} />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Texte>{t(textes.texte)}</Texte>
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
