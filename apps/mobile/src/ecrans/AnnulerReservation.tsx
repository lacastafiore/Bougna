import { type ReponseReservation, schemaAnnulation } from '@bougna/shared';
import { useTranslation } from 'react-i18next';
import { ErreurApi } from '@/api/erreurs';
import { useAnnuler, useDecompte } from '@/api/location';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Champ } from '@/composants/Champ';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';
import { formaterMontant } from '@/outils/montants';

/** US-CLI-07 : le montant rendu est affiché avant de confirmer. */
export function AnnulerReservation({
  reservation: { id, statut },
  onFermer,
}: {
  reservation: ReponseReservation;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const decompte = useDecompte(id);
  const annulation = useAnnuler(id);
  const formulaire = useFormulaire({ motif: '' });
  const impayee = statut === 'EN_ATTENTE_PAIEMENT';
  const { data } = decompte;

  const annuler = () => {
    if (!data) return;
    const corps = formulaire.valider(schemaAnnulation, {
      motif: formulaire.valeurs.motif.trim() || undefined,
      montantRembourseAttendu: data.montantRembourse,
    });
    if (!corps) return;
    annulation.mutate(corps, {
      onSuccess: () => {
        annoncer(t('reservation.annulee'));
        onFermer();
      },
      onError: (erreur) => {
        // Un palier vient d'être franchi : le nouveau montant s'affiche avant tout.
        if (erreur instanceof ErreurApi && erreur.code === 'REMBOURSEMENT_MODIFIE') {
          void decompte.refetch();
        }
      },
    });
  };
  return (
    <Feuille
      titre={t('reservation.annulerTitre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={annulation.error} />
          <Bouton
            genre="danger"
            titre={t('reservation.confirmerAnnulation')}
            desactive={!data || decompte.isFetching}
            enCours={annulation.isPending}
            onPress={annuler}
          />
          <Bouton genre="lien" titre={t('reservation.garder')} onPress={onFermer} />
        </>
      }
    >
      {data ? (
        impayee ? (
          <Texte>{t('reservation.renoncerTexte')}</Texte>
        ) : (
          <Bandeau ton={data.remboursementPct < 100 ? 'attention' : 'info'}>
            {data.montantRembourse > 0
              ? t('reservation.rendu', {
                  montant: formaterMontant(data.montantRembourse),
                  pct: data.remboursementPct,
                })
              : t('reservation.nonRendu')}
          </Bandeau>
        )
      ) : decompte.error ? (
        <EtatErreur erreur={decompte.error} reessayer={() => void decompte.refetch()} />
      ) : (
        <Squelette hauteurs={[48]} />
      )}
      {!impayee && (
        <Champ
          libelle={t('reservation.motifAnnulation')}
          value={formulaire.valeurs.motif}
          onChangeText={(motif) => formulaire.changer('motif', motif)}
          erreur={formulaire.erreurs.motif}
          maxLength={500}
          multiline
        />
      )}
    </Feuille>
  );
}
