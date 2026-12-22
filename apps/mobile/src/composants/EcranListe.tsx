import { couleurs, espaces } from '@bougna/ui';
import { type ReactElement, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Format } from '@/outils/ecran';
import { useFormat } from '@/outils/ecran';
import { Bouton } from './Bouton';
import { EtatErreur, Squelette } from './Etats';

const COLONNES: Record<Format, number> = { mobile: 1, tablette: 2, bureau: 3 };

/** Ce que la liste utilise d'une requête paginée. */
interface RequetePaginee<T> {
  data: { pages: { data: T[] }[] } | undefined;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
  refetch: () => Promise<unknown>;
}

/** Liste chargée page par page, sur 1, 2 ou 3 colonnes selon l'écran. */
export function EcranListe<T extends { id: string }>({
  requete,
  entete,
  avant = [],
  uneColonne = false,
  vide,
  rendre,
}: {
  requete: RequetePaginee<T>;
  entete: ReactNode;
  /** Éléments placés en tête, venus d'une autre requête. */
  avant?: T[];
  /** Texte à lire de haut en bas, quelle que soit la largeur. */
  uneColonne?: boolean;
  vide: ReactElement;
  rendre: (element: T, vertical: boolean) => ReactElement;
}) {
  const { t } = useTranslation();
  const { top, bottom } = useSafeAreaInsets();
  const format = useFormat();
  const colonnes = uneColonne ? 1 : COLONNES[format];
  // Seulement au geste de l'utilisateur : les actualisations de fond sont silencieuses.
  const [tiree, setTiree] = useState(false);
  const { data, error, hasNextPage, isFetchingNextPage, isFetchNextPageError } = requete;
  const connus = new Set<string>();
  // Une location créée entre deux pages décale la suite : pas de doublon.
  const elements = [...avant, ...(data?.pages.flatMap((page) => page.data) ?? [])].filter(
    ({ id }) => !connus.has(id) && connus.add(id),
  );
  const suite = () => {
    if (hasNextPage && !isFetchingNextPage) void requete.fetchNextPage();
  };
  const reessayer = () => void requete.refetch();
  const actualiser = () => {
    setTiree(true);
    void requete.refetch().finally(() => setTiree(false));
  };
  return (
    <FlatList
      // Le nombre de colonnes ne peut pas changer sans recréer la liste.
      key={colonnes}
      data={data ? elements : []}
      numColumns={colonnes}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => (
        <View style={{ flex: 1 / colonnes }}>{rendre(item, colonnes > 1)}</View>
      )}
      columnWrapperStyle={colonnes > 1 ? { gap: espaces.l } : undefined}
      ListHeaderComponent={<View style={{ gap: espaces.l }}>{entete}</View>}
      ListEmptyComponent={
        data ? (
          vide
        ) : error ? (
          <EtatErreur erreur={error} reessayer={reessayer} />
        ) : (
          <Squelette hauteurs={[130, 130, 130]} />
        )
      }
      ListFooterComponent={
        isFetchingNextPage ? (
          <Squelette hauteurs={[130]} />
        ) : isFetchNextPageError ? (
          <Bouton genre="secondaire" titre={t('commun.reessayer')} onPress={suite} />
        ) : hasNextPage ? (
          // Utile au clavier et aux lecteurs d'écran, qui ne font pas défiler.
          <Bouton genre="lien" titre={t('commun.chargerPlus')} onPress={suite} />
        ) : undefined
      }
      onEndReached={isFetchNextPageError ? undefined : suite}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl refreshing={tiree} onRefresh={actualiser} tintColor={couleurs.bleu600} />
      }
      style={styles.page}
      contentContainerStyle={[
        styles.contenu,
        uneColonne && { maxWidth: 720 },
        { paddingTop: top + espaces.l, paddingBottom: bottom + espaces.xl },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: couleurs.papier },
  contenu: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
    paddingHorizontal: espaces.l,
    gap: espaces.l,
  },
});
