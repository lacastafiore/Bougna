import {
  type ReponseMoyenEncaissement,
  schemaMoyenEncaissement,
  TypeMoyenEncaissement,
} from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useGererMoyens, useMoyens } from '@/api/loueur';
import { Badge } from '@/composants/Badge';
import { Bandeau, BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { Champ } from '@/composants/Champ';
import { EtatErreur, Squelette } from '@/composants/Etats';
import { Feuille } from '@/composants/Feuille';
import { Puces } from '@/composants/Puces';
import { Texte } from '@/composants/Texte';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

/** US-LOU-06 : où Bougna verse les revenus. Le numéro complet n'est jamais renvoyé. */
export function MoyensEncaissement() {
  const { t } = useTranslation();
  const { data: moyens, error, refetch } = useMoyens(true);
  const [ajouter, setAjouter] = useState(false);
  return (
    <Carte titre={t('revenus.moyens')}>
      {moyens ? (
        <>
          {moyens.length === 0 ? (
            <Bandeau ton="attention">{t('revenus.moyenManquant')}</Bandeau>
          ) : (
            moyens.map((moyen) => <Moyen key={moyen.id} moyen={moyen} />)
          )}
          <Texte variante="petit">{t('revenus.moyensAide')}</Texte>
          <Bouton
            genre="secondaire"
            icone="plus"
            titre={t('revenus.ajouter')}
            onPress={() => setAjouter(true)}
          />
        </>
      ) : error ? (
        <EtatErreur erreur={error} reessayer={() => void refetch()} />
      ) : (
        <Squelette hauteurs={[60]} />
      )}
      {ajouter && <Ajouter onFermer={() => setAjouter(false)} />}
    </Carte>
  );
}

function Moyen({ moyen: m }: { moyen: ReponseMoyenEncaissement }) {
  const { t } = useTranslation();
  const [ouvert, setOuvert] = useState(false);
  const gestion = useGererMoyens();
  const nom = `${t(`revenus.types.${m.type}`)} ${m.numeroMasque}`;
  const terminer = (message: string) => ({
    onSuccess: () => {
      annoncer(message);
      setOuvert(false);
    },
  });
  return (
    <View style={styles.moyen}>
      <View style={{ flex: 1 }}>
        <Texte variante="fort">{nom}</Texte>
        <Texte variante="petit">{m.titulaire}</Texte>
      </View>
      {m.estDefaut && <Badge ton="succes" texte={t('revenus.defaut')} />}
      <Bouton
        genre="lien"
        titre={t('commun.modifier')}
        libelle={`${t('commun.modifier')} : ${nom}`}
        onPress={() => setOuvert(true)}
      />
      {ouvert && (
        <Feuille
          titre={nom}
          onFermer={() => setOuvert(false)}
          pied={
            <>
              <BandeauErreur erreur={gestion.error} />
              {!m.estDefaut && (
                <Bouton
                  titre={t('revenus.utiliser')}
                  desactive={gestion.isPending}
                  onPress={() => gestion.mutate({ parDefaut: m.id }, terminer(t('revenus.change')))}
                />
              )}
              <Bouton
                genre="danger"
                titre={t('revenus.supprimer')}
                desactive={gestion.isPending}
                onPress={() => gestion.mutate({ supprimer: m.id }, terminer(t('revenus.supprime')))}
              />
            </>
          }
        >
          <Texte>{m.titulaire}</Texte>
        </Feuille>
      )}
    </View>
  );
}

function Ajouter({ onFermer }: { onFermer: () => void }) {
  const { t } = useTranslation();
  const gestion = useGererMoyens();
  const formulaire = useFormulaire({
    type: TypeMoyenEncaissement.AIRTEL as TypeMoyenEncaissement,
    titulaire: '',
    numero: '',
  });
  const { valeurs, erreurs, changer } = formulaire;
  const banque = valeurs.type === 'BANQUE';
  const envoyer = () => {
    const corps = formulaire.valider(schemaMoyenEncaissement);
    if (!corps) return;
    gestion.mutate(
      { ajouter: corps },
      {
        onSuccess: () => {
          annoncer(t('revenus.ajoute'));
          onFermer();
        },
        onError: (erreur) => formulaire.recevoir(erreur),
      },
    );
  };
  return (
    <Feuille
      titre={t('revenus.ajouterTitre')}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={gestion.error} />
          <Bouton titre={t('revenus.enregistrer')} enCours={gestion.isPending} onPress={envoyer} />
        </>
      }
    >
      <Puces
        titre={t('revenus.type')}
        options={(['AIRTEL', 'MOOV', 'BANQUE'] as const).map((valeur) => ({
          valeur,
          libelle: t(`revenus.types.${valeur}`),
        }))}
        valeur={valeurs.type}
        onChange={(type) => {
          if (!type) return;
          changer('type', type);
          changer('numero', '');
        }}
      />
      <Champ
        libelle={t('revenus.titulaire')}
        value={valeurs.titulaire}
        onChangeText={(valeur) => changer('titulaire', valeur)}
        erreur={erreurs.titulaire}
        autoComplete="name"
        maxLength={120}
      />
      <Champ
        key={String(banque)}
        libelle={t(banque ? 'revenus.compte' : 'revenus.numero')}
        value={valeurs.numero}
        onChangeText={(valeur) => changer('numero', valeur)}
        erreur={erreurs.numero}
        inputMode={banque ? 'text' : 'tel'}
        autoCapitalize={banque ? 'characters' : 'none'}
        autoCorrect={false}
        autoComplete="off"
        maxLength={50}
      />
    </Feuille>
  );
}

const styles = StyleSheet.create({
  moyen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.s,
    paddingBottom: espaces.s,
    borderBottomWidth: 1,
    borderBottomColor: couleurs.trait,
  },
});
