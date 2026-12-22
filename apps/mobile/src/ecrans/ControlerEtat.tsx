import {
  type ReponseEtatDesLieux,
  type ReponseReservation,
  schemaCorrectionDepart,
} from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useRemise } from '@/api/etat';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Case } from '@/composants/Case';
import { Champ } from '@/composants/Champ';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { basculer } from '@/outils/etat';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';
import { DetailEtat, type SectionEtat, sectionsDe } from './Etat';

/** Le client contrôle chaque partie avant d'accepter : la location commence alors (10.5). */
export function ControlerEtat({
  reservation,
  etat,
  etatVuLe,
  onFini,
}: {
  reservation: ReponseReservation;
  etat: ReponseEtatDesLieux;
  etatVuLe: string;
  /** Accepté, ou renvoyé au loueur. */
  onFini: () => void;
}) {
  const { t } = useTranslation();
  const [verifiees, setVerifiees] = useState<SectionEtat[]>([]);
  const [oubli, setOubli] = useState(false);
  const [remarques, setRemarques] = useState('');
  const [corriger, setCorriger] = useState(false);
  const accord = useRemise(reservation.id);
  const complet = sectionsDe(etat).every((section) => verifiees.includes(section));

  const accepter = () => {
    if (!complet) return setOubli(true);
    accord.mutate(
      { action: 'accepter', etatVuLe, remarques: remarques.trim() || undefined },
      {
        onSuccess: () => {
          annoncer(t('etat.accepte'));
          onFini();
        },
      },
    );
  };
  return (
    <>
      <Texte>{t('etat.controlerAide')}</Texte>
      <DetailEtat
        reservation={reservation}
        etat={etat}
        modifiable
        sous={(section) => (
          <View style={styles.accord}>
            <Case
              libelle={t(`etat.verifie.${section}`)}
              cochee={verifiees.includes(section)}
              onChange={(cochee) => setVerifiees(basculer(verifiees, section, cochee))}
              erreur={
                oubli && !verifiees.includes(section) ? t('etat.verifieObligatoire') : undefined
              }
            />
          </View>
        )}
      />
      <Champ
        libelle={t('etat.mesRemarques')}
        aide={t('etat.mesRemarquesAide')}
        value={remarques}
        onChangeText={setRemarques}
        maxLength={1000}
        multiline
      />
      <Bandeau ton="attention" titre={t('etat.engagement')}>
        {t('etat.engagementTexte')}
      </Bandeau>
      {oubli && !complet && <Bandeau ton="erreur">{t('etat.aVerifier')}</Bandeau>}
      <BandeauErreur erreur={accord.error} />
      <Bouton titre={t('etat.accepter')} enCours={accord.isPending} onPress={accepter} />
      <Bouton
        genre="secondaire"
        titre={t('etat.signaler')}
        desactive={accord.isPending}
        onPress={() => setCorriger(true)}
      />
      {corriger && (
        <Corriger id={reservation.id} onEnvoyee={onFini} onFermer={() => setCorriger(false)} />
      )}
    </>
  );
}

function Corriger({
  id,
  onEnvoyee,
  onFermer,
}: {
  id: string;
  onEnvoyee: () => void;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const demande = useRemise(id);
  const formulaire = useFormulaire({ motif: '' });
  const envoyer = () => {
    const corps = formulaire.valider(schemaCorrectionDepart);
    if (!corps) return;
    demande.mutate(
      { action: 'corriger', ...corps },
      {
        onSuccess: () => {
          annoncer(t('etat.correctionEnvoyee'));
          onEnvoyee();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t('etat.signaler')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={demande.error} />
          <Bouton
            titre={t('etat.demanderCorrection')}
            enCours={demande.isPending}
            onPress={envoyer}
          />
          <Bouton genre="lien" titre={t('commun.fermer')} onPress={onFermer} />
        </>
      }
    >
      <Texte>{t('etat.signalerAide')}</Texte>
      <Champ
        libelle={t('etat.aCorriger')}
        value={formulaire.valeurs.motif}
        onChangeText={(motif) => formulaire.changer('motif', motif)}
        erreur={formulaire.erreurs.motif}
        maxLength={500}
        multiline
      />
    </Feuille>
  );
}

const styles = StyleSheet.create({
  accord: { paddingTop: espaces.s, borderTopWidth: 1, borderTopColor: couleurs.trait },
});
