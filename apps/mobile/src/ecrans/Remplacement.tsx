import type { ReponseReservation, ReponseResultat } from '@bougna/shared';
import { espaces } from '@bougna/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import {
  useChoisirRemplacement,
  useFiche,
  useRemplacement,
  useRenoncerRemplacement,
} from '@/api/location';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte, Ligne } from '@/composants/Carte';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { formaterInstant } from '@/outils/dates';
import { useCleIdempotence } from '@/outils/idempotence';
import { annoncer } from '@/outils/memoire';
import { formaterMontant } from '@/outils/montants';
import { tempsRestant } from '@/outils/reservation';
import { ChoixVehicule } from './ChoixVehicule';
import { Galerie } from './Galerie';
import { Politique } from './Prix';

/** La location ne peut pas avoir lieu : le client choisit un autre véhicule, déjà payé. */
export function CarteRemplacement({ reservation: r }: { reservation: ReponseReservation }) {
  if (r.remplacement?.statut !== 'OUVERT') return null;
  return <Choix reservation={r} expireLe={r.remplacement.expireLe} />;
}

function Choix({
  reservation: r,
  expireLe,
}: {
  reservation: ReponseReservation;
  expireLe: string;
}) {
  const { t } = useTranslation();
  const { data, error, refetch } = useRemplacement(r.id);
  const [vu, setVu] = useState<ReponseResultat | null>(null);
  const [renoncer, setRenoncer] = useState(false);
  const montant = formaterMontant(r.montantTotal);
  const duree = tempsRestant(expireLe, new Date());
  const lister = (titre: string, vehicules: ReponseResultat[]) =>
    vehicules.length > 0 && (
      <View style={{ gap: espaces.s }}>
        <Texte variante="fort">{titre}</Texte>
        {vehicules.map((vehicule) => (
          <ChoixVehicule key={vehicule.id} vehicule={vehicule} onPress={() => setVu(vehicule)}>
            <Texte variante="fort" couleur="bleu600">
              {t('remplacement.voir')}
            </Texte>
          </ChoixVehicule>
        ))}
      </View>
    );
  return (
    <Carte titre={t('remplacement.titre')}>
      <Bandeau ton="attention" titre={t('remplacement.rienAPayer')}>
        {duree
          ? t('remplacement.delai', { montant, date: formaterInstant(expireLe), duree })
          : t('remplacement.fini', { montant })}
      </Bandeau>
      {data ? (
        data.propose || data.similaires.length > 0 ? (
          <>
            {data.propose && lister(t('remplacement.propose'), [data.propose])}
            {lister(t('remplacement.similaires'), data.similaires)}
            <Texte variante="petit">{t('remplacement.premier')}</Texte>
          </>
        ) : (
          <Texte>{t('remplacement.aucun')}</Texte>
        )
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[100, 100]} />
      )}
      <Bouton
        genre="secondaire"
        titre={t('remplacement.rembourser')}
        onPress={() => setRenoncer(true)}
      />
      {vu && <Detail reservation={r} vehicule={vu} onFermer={() => setVu(null)} />}
      {renoncer && <Renoncer id={r.id} montant={montant} onFermer={() => setRenoncer(false)} />}
    </Carte>
  );
}

/** Ce qui change par rapport au premier véhicule, avant de confirmer. */
function Detail({
  reservation: r,
  vehicule: v,
  onFermer,
}: {
  reservation: ReponseReservation;
  vehicule: ReponseResultat;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: fiche, error, refetch } = useFiche(v.id);
  const choix = useChoisirRemplacement(r.id);
  const cle = useCleIdempotence();
  const choisir = () => {
    const corps = { vehiculeId: v.id };
    choix.mutate(
      { corps, cle: cle(corps) },
      {
        onSuccess: ({ id }) => {
          annoncer(t('remplacement.confirme'));
          onFermer();
          router.replace({ pathname: '/reservations/[id]', params: { id } });
        },
      },
    );
  };
  return (
    <Feuille
      titre={`${v.marque} ${v.modele} ${v.annee}`}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={choix.error} />
          <Bouton
            titre={t('remplacement.choisir')}
            enCours={choix.isPending}
            desactive={!fiche}
            onPress={choisir}
          />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      {fiche ? (
        <>
          <Galerie photos={fiche.photos} />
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
            valeur={[fiche.zone, fiche.ville].filter(Boolean).join(', ')}
          />
          <Ligne
            icone="voiture"
            libelle={fiche.categorie}
            valeur={[
              t(`vehicule.boites.${fiche.boite}`),
              t(`vehicule.carburants.${fiche.carburant}`),
              t('vehicule.places', { nombre: fiche.nbPlaces }),
            ].join(', ')}
          />
          <Ligne
            icone="route"
            libelle={t('vehicule.kilometrage')}
            valeur={
              fiche.kilometrageInclusJour === null
                ? t('vehicule.kilometrageIllimite')
                : t('vehicule.kilometrageJour', { nombre: fiche.kilometrageInclusJour })
            }
          />
          <Ligne icone="profil" libelle={t('reservation.loueur')} valeur={fiche.loueur.nom} />
          {fiche.description !== null && <Texte>{fiche.description}</Texte>}
          <Bandeau ton="succes">
            {t('remplacement.dejaPaye', { montant: formaterMontant(r.montantTotal) })}
          </Bandeau>
          {fiche.caution > 0 && (
            <Bandeau
              ton="attention"
              titre={t('prix.caution', { montant: formaterMontant(fiche.caution) })}
            >
              {t('prix.cautionTexte')}
            </Bandeau>
          )}
          <View style={{ gap: espaces.xs }}>
            <Texte variante="fort">{t('prix.annulation')}</Texte>
            <Politique montants={r} />
          </View>
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[180, 40, 40]} />
      )}
    </Feuille>
  );
}

function Renoncer({
  id,
  montant,
  onFermer,
}: {
  id: string;
  montant: string;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const remboursement = useRenoncerRemplacement(id);
  return (
    <Feuille
      titre={t('remplacement.rembourserTitre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={remboursement.error} />
          <Bouton
            titre={t('remplacement.rembourser')}
            enCours={remboursement.isPending}
            onPress={() =>
              remboursement.mutate(undefined, {
                onSuccess: () => {
                  annoncer(t('remplacement.rembourse'));
                  onFermer();
                },
              })
            }
          />
          <Bouton genre="lien" titre={t('remplacement.retour')} onPress={onFermer} />
        </>
      }
    >
      <Bandeau ton="attention">{t('remplacement.rembourserTexte', { montant })}</Bandeau>
    </Feuille>
  );
}

/** Lien entre la réservation qui n'a pas eu lieu et celle qui la remplace. */
export function LiensRemplacement({ reservation: r }: { reservation: ReponseReservation }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { remplacement, remplace, vuePar } = r;
  const ouvrir = (id: string) => router.push({ pathname: '/reservations/[id]', params: { id } });
  const nouvelle = remplacement?.nouvelle;
  const propose = remplacement?.propose;
  const vehicule = propose ? `${propose.marque} ${propose.modele}` : '';
  return (
    <>
      {vuePar === 'loueur' && propose && remplacement && !nouvelle && (
        <Bandeau ton={remplacement.statut === 'OUVERT' ? 'attente' : 'info'}>
          {remplacement.statut === 'OUVERT'
            ? t('proposition.attente', { vehicule, date: formaterInstant(remplacement.expireLe) })
            : t('proposition.sansSuite', { vehicule })}
        </Bandeau>
      )}
      {nouvelle && (
        <>
          <Bandeau ton="succes">
            {t(vuePar === 'loueur' ? 'proposition.acceptee' : 'remplacement.choisi', { vehicule })}
          </Bandeau>
          <Bouton titre={t('remplacement.nouvelle')} onPress={() => ouvrir(nouvelle.id)} />
        </>
      )}
      {remplace && (
        <>
          <Texte variante="petit">
            {t(vuePar === 'loueur' ? 'proposition.remplace' : 'remplacement.remplace', {
              reference: remplace.reference,
            })}
          </Texte>
          <Bouton
            genre="lien"
            titre={t('remplacement.ancienne')}
            onPress={() => ouvrir(remplace.id)}
          />
        </>
      )}
    </>
  );
}
