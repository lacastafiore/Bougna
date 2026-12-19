import { CIBLE_TACTILE, couleurs, espaces, rayons } from '@bougna/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useConfig } from '@/api/requetes';
import { EST_WEB } from '@/outils/config';
import { choisirDocument, choisirImage, type FichierChoisi, prendrePhoto } from '@/outils/fichiers';
import { Bouton } from './Bouton';
import { Icone } from './Icone';
import { Texte } from './Texte';

const SOURCES = EST_WEB
  ? ([{ titre: 'fichier.choisir', icone: 'document', ouvrir: choisirDocument }] as const)
  : ([
      { titre: 'fichier.photo', icone: 'photo', ouvrir: prendrePhoto },
      { titre: 'fichier.image', icone: 'image', ouvrir: choisirImage },
      { titre: 'fichier.pdf', icone: 'document', ouvrir: choisirDocument },
    ] as const);

/** Photo, image ou PDF. La taille est contrôlée avant l'envoi, pour épargner le réseau. */
export function ChoixFichier({
  libelle,
  fichier,
  onChange,
  erreur,
}: {
  libelle: string;
  fichier: FichierChoisi | null;
  onChange: (fichier: FichierChoisi | null) => void;
  erreur?: string;
}) {
  const { t } = useTranslation();
  const taille = useConfig().data?.documentTailleMaxMo;
  const [refus, setRefus] = useState<string>();

  const choisir = async (ouvrir: (typeof SOURCES)[number]['ouvrir']) => {
    setRefus(undefined);
    try {
      const choix = await ouvrir();
      if (choix === 'refuse') setRefus(t('fichier.cameraRefusee'));
      else if (choix && taille && (choix.taille ?? 0) > taille * 1024 * 1024) {
        setRefus(t('fichier.tropLourd', { taille }));
      } else if (choix) onChange(choix);
    } catch {
      setRefus(t('erreurs.inconnue'));
    }
  };

  const message = refus ?? erreur;
  return (
    <View style={{ gap: espaces.s }}>
      <Texte variante="etiquette">{libelle}</Texte>
      {fichier ? (
        <View style={styles.choisi}>
          <Icone nom="document" />
          <Texte variante="fort" numberOfLines={1} style={{ flex: 1 }}>
            {fichier.nom}
          </Texte>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('fichier.retirer')}
            onPress={() => onChange(null)}
            style={styles.retirer}
          >
            <Icone nom="fermer" taille={18} couleur={couleurs.encre500} />
          </Pressable>
        </View>
      ) : (
        SOURCES.map(({ titre, icone, ouvrir }) => (
          <Bouton
            key={titre}
            titre={t(titre)}
            icone={icone}
            genre="secondaire"
            onPress={() => void choisir(ouvrir)}
          />
        ))
      )}
      {message !== undefined ? (
        <Texte variante="petit" couleur="rouge700" accessibilityLiveRegion="polite">
          {message}
        </Texte>
      ) : (
        taille !== undefined && <Texte variante="petit">{t('fichier.formats', { taille })}</Texte>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  choisi: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaces.m,
    paddingLeft: espaces.m,
    borderRadius: rayons.champ,
    backgroundColor: couleurs.bleu50,
  },
  retirer: {
    width: CIBLE_TACTILE,
    height: CIBLE_TACTILE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
