import { couleurs, espaces } from '@bougna/ui';
import { type Href, Link, usePathname } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Espace } from '@/api/espace';
import { useNombreDemandes } from '@/api/loueur';
import { useMessagesNonLus } from '@/api/messagerie';
import { useNonLues } from '@/api/notifications';
import { useSession } from '@/api/session';
import { useFormat } from '@/outils/ecran';
import { Compteur } from './Compteur';
import { Icone, type NomIcone } from './Icone';
import { Logo } from './Logo';
import { familles, Texte } from './Texte';

interface Onglet {
  href: Href & string;
  titre: `navigation.${'recherche' | 'reservations' | 'annonces' | 'calendrier' | 'messages' | 'notifications' | 'profil' | 'menu'}`;
  icone: NomIcone;
  /** Pages ouvertes depuis cet onglet, sans en porter l'adresse. */
  aussi?: readonly string[];
}

const MESSAGES: Onglet = { href: '/messages', titre: 'navigation.messages', icone: 'bulle' };
/** Sur mobile, la barre est pleine : la cloche est en haut de la première page. */
const NOTIFICATIONS: Onglet = {
  href: '/notifications',
  titre: 'navigation.notifications',
  icone: 'cloche',
};
const ONGLETS: Record<Espace, Onglet[]> = {
  client: [
    { href: '/recherche', titre: 'navigation.recherche', icone: 'recherche' },
    { href: '/reservations', titre: 'navigation.reservations', icone: 'calendrier' },
    MESSAGES,
    { href: '/profil', titre: 'navigation.profil', icone: 'profil' },
  ],
  loueur: [
    { href: '/annonces', titre: 'navigation.annonces', icone: 'voiture' },
    { href: '/calendrier', titre: 'navigation.calendrier', icone: 'calendrier' },
    { href: '/reservations', titre: 'navigation.reservations', icone: 'demandes' },
    MESSAGES,
    {
      href: '/profil',
      titre: 'navigation.menu',
      icone: 'menu',
      aussi: ['/statistiques', '/revenus'],
    },
  ],
};

const estActif = (href: string, chemin: string) => chemin === href || chemin.startsWith(`${href}/`);

/** Sur mobile, la barre du prix ou la saisie d'un message remplace la navigation. */
const PLEIN_ECRAN = /^\/(recherche|messages)\/.|\/paiement$/;

/** Barre basse sur mobile, rail sur tablette, menu complet sur ordinateur. */
export function Navigation() {
  const { t } = useTranslation();
  const format = useFormat();
  const chemin = usePathname();
  const { espace, statut } = useSession();
  const demandes = useNombreDemandes(statut === 'connecte' && espace === 'loueur');
  const { top, bottom, left } = useSafeAreaInsets();
  const nonLues = useNonLues();
  const messages = useMessagesNonLus();
  const bas = format === 'mobile';
  const onglets = [...ONGLETS[espace]];
  if (!bas && statut === 'connecte') onglets.splice(-1, 0, NOTIFICATIONS);
  if (bas && PLEIN_ECRAN.test(chemin)) return null;
  const marges = bas
    ? { paddingBottom: bottom + espaces.xs }
    : { paddingTop: top + espaces.xl, paddingLeft: left + (format === 'bureau' ? espaces.l : 0) };
  return (
    <View
      role="navigation"
      aria-label={t('navigation.principale')}
      style={[styles.barre, styles[format], marges]}
    >
      {!bas && (
        <View style={styles.logo}>
          <Logo clair sansNom={format === 'tablette'} />
        </View>
      )}
      {onglets.map(({ href, titre, icone, aussi = [] }) => {
        const actif = [href, ...aussi].some((page) => estActif(page, chemin));
        const nombre =
          href === NOTIFICATIONS.href
            ? nonLues
            : href === MESSAGES.href
              ? messages
              : espace === 'loueur' && href === '/reservations'
                ? demandes
                : 0;
        const annonce =
          href === NOTIFICATIONS.href
            ? t('notifications.nonLues', { count: nombre })
            : href === MESSAGES.href
              ? t('messagerie.nonLus', { count: nombre })
              : t('recues.nombre', { nombre });
        const couleur = bas
          ? couleurs[actif ? 'bleu600' : 'encre500']
          : actif
            ? couleurs.carte
            : 'rgba(255,255,255,0.72)';
        return (
          <Link key={href} href={href} asChild>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={nombre > 0 ? `${t(titre)}, ${annonce}` : t(titre)}
              accessibilityState={{ selected: actif }}
              aria-current={actif ? 'page' : undefined}
              style={StyleSheet.flatten([
                styles.onglet,
                formats[format],
                !bas && actif && { backgroundColor: couleurs.bleu600 },
              ])}
            >
              <View>
                <Icone nom={icone} couleur={couleur} />
                <Compteur nombre={nombre} />
              </View>
              <Texte
                numberOfLines={1}
                style={{
                  color: couleur,
                  fontFamily: familles.fort,
                  fontSize: format === 'bureau' ? 14 : 11,
                  lineHeight: format === 'bureau' ? 20 : 14,
                }}
              >
                {t(titre)}
              </Texte>
            </Pressable>
          </Link>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  barre: { backgroundColor: couleurs.encre900 },
  mobile: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: espaces.xs,
    backgroundColor: couleurs.carte,
    borderTopWidth: 1,
    borderTopColor: couleurs.trait,
  },
  tablette: { width: 88, alignItems: 'center', gap: espaces.s },
  bureau: { width: 248, paddingRight: espaces.l, gap: espaces.xs },
  logo: { paddingBottom: espaces.l, paddingHorizontal: espaces.s },
  onglet: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});

const formats = StyleSheet.create({
  mobile: { flex: 1, gap: 2 },
  tablette: { width: 76, minHeight: 60, borderRadius: 12, gap: espaces.xs },
  bureau: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: espaces.m,
    paddingHorizontal: espaces.m,
    borderRadius: 10,
  },
});
