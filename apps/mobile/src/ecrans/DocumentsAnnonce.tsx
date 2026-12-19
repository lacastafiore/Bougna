import {
  DOCUMENTS_A_EXPIRATION,
  DOCUMENTS_VEHICULE,
  type ReponseAnnonce,
  schemaDepotDocument,
} from '@bougna/shared';
import { couleurs, espaces } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useDeposerDocumentVehicule } from '@/api/loueur';
import { BandeauErreur } from '@/composants/Bandeau';
import { Bouton } from '@/composants/Bouton';
import { Carte } from '@/composants/Carte';
import { ChampDate } from '@/composants/Champ';
import { ChoixFichier } from '@/composants/ChoixFichier';
import { Feuille } from '@/composants/Feuille';
import { Texte } from '@/composants/Texte';
import { lireDocument, type TypeDocumentVehicule } from '@/outils/annonce';
import { depuisIso, versIso } from '@/outils/dates';
import type { FichierChoisi } from '@/outils/fichiers';
import { useFormulaire } from '@/outils/formulaire';
import { annoncer } from '@/outils/memoire';

/** Documents exigés avant publication (arbitrage ÉTAPE 0), et leur renouvellement. */
export function DocumentsAnnonce({ annonce }: { annonce: ReponseAnnonce }) {
  const { t } = useTranslation();
  const [type, setType] = useState<TypeDocumentVehicule | null>(null);
  return (
    <Carte titre={t('annonce.documents')}>
      <Texte variante="petit">{t('annonce.documentsAide')}</Texte>
      {DOCUMENTS_VEHICULE.map((document) => {
        const { actuel, nouveau } = lireDocument(annonce.documents, document);
        const affiche = actuel ?? nouveau;
        const probleme = !affiche || affiche.statut === 'EXPIRE' || affiche.statut === 'REJETE';
        const motif = nouveau?.motifRejet;
        return (
          <View key={document} style={styles.ligne}>
            <View style={{ flex: 1 }}>
              <Texte variante="fort">{t(`annonce.typesDocuments.${document}`)}</Texte>
              <Texte variante="petit" couleur={probleme ? 'rouge700' : 'encre500'}>
                {affiche
                  ? [
                      t(`identite.documents.${affiche.statut}`),
                      affiche.dateExpiration !== null &&
                        affiche.statut !== 'EXPIRE' &&
                        t('annonce.documentExpire', { date: depuisIso(affiche.dateExpiration) }),
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : t('annonce.documentManquant')}
              </Texte>
              {actuel && nouveau && (
                <Texte variante="petit">
                  {t('annonce.documentNouveau', {
                    statut: t(`identite.documents.${nouveau.statut}`).toLowerCase(),
                  })}
                </Texte>
              )}
              {motif != null && (
                <Texte variante="petit" couleur="rouge700">
                  {t('annonce.motif', { motif })}
                </Texte>
              )}
            </View>
            {annonce.statut !== 'ARCHIVEE' && (
              <Bouton
                genre="lien"
                titre={t(affiche ? 'annonce.remplacerDocument' : 'annonce.ajouterDocument')}
                libelle={`${t(affiche ? 'annonce.remplacerDocument' : 'annonce.ajouterDocument')} : ${t(`annonce.typesDocuments.${document}`)}`}
                onPress={() => setType(document)}
              />
            )}
          </View>
        );
      })}
      {type && <Depot annonceId={annonce.id} type={type} onFermer={() => setType(null)} />}
    </Carte>
  );
}

function Depot({
  annonceId,
  type,
  onFermer,
}: {
  annonceId: string;
  type: TypeDocumentVehicule;
  onFermer: () => void;
}) {
  const { t } = useTranslation();
  const [fichier, setFichier] = useState<FichierChoisi | null>(null);
  const formulaire = useFormulaire({ dateExpiration: '' });
  const { valeurs, erreurs } = formulaire;
  const depot = useDeposerDocumentVehicule(annonceId);
  const expire = (DOCUMENTS_A_EXPIRATION as readonly string[]).includes(type);

  const envoyer = () => {
    const dateExpiration = expire ? versIso(valeurs.dateExpiration) : undefined;
    if (dateExpiration === null || !fichier) {
      formulaire.setErreurs({
        ...(dateExpiration === null ? { dateExpiration: t('commun.dateInvalide') } : {}),
        ...(fichier ? {} : { fichier: t('fichier.obligatoire') }),
      });
      return;
    }
    const saisie = { type, vehiculeId: annonceId, dateExpiration };
    if (!formulaire.valider(schemaDepotDocument, saisie)) return;
    depot.mutate(
      { type, fichier, dateExpiration },
      {
        onSuccess: () => {
          annoncer(t('annonce.documentEnvoye'));
          onFermer();
        },
      },
    );
  };
  return (
    <Feuille
      titre={t(`annonce.typesDocuments.${type}`)}
      onFermer={onFermer}
      pied={
        <>
          <BandeauErreur erreur={depot.error} />
          <Bouton
            titre={t('annonce.envoyerDocument')}
            enCours={depot.isPending}
            onPress={envoyer}
          />
        </>
      }
    >
      <ChoixFichier
        libelle={t('annonce.fichier')}
        fichier={fichier}
        erreur={erreurs.fichier}
        onChange={(choisi) => {
          setFichier(choisi);
          formulaire.setErreurs(({ fichier: _corrige, ...autres }) => autres);
        }}
      />
      {expire && (
        <ChampDate
          libelle={t('annonce.expiration')}
          value={valeurs.dateExpiration}
          onChangeText={(valeur) => formulaire.changer('dateExpiration', valeur)}
          erreur={erreurs.dateExpiration}
        />
      )}
    </Feuille>
  );
}

const styles = StyleSheet.create({
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.s,
    paddingTop: espaces.m,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
});
