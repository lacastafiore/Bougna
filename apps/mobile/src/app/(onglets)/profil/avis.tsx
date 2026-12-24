import { useTranslation } from 'react-i18next';
import { useAvisRecus } from '@/api/avis';
import { useSession } from '@/api/session';
import { EtatVide } from '@/composants/Etats';
import { Moyenne } from '@/composants/Etoiles';
import { PageProfil } from '@/composants/PageProfil';
import { Texte } from '@/composants/Texte';
import { AvisDuProfil, ListeAvis } from '@/ecrans/Avis';

/** Avis reçus dans l'espace affiché : comme client, ou comme loueur. */
export default function PageAvis() {
  const { t } = useTranslation();
  const espace = useSession((s) => s.espace);
  const connecte = useSession((s) => s.statut === 'connecte');
  return (
    <PageProfil titre={t('avis.recus')}>
      <Texte>{t(espace === 'client' ? 'avis.recusClient' : 'avis.recusLoueur')}</Texte>
      {connecte && <Recus />}
    </PageProfil>
  );
}

function Recus() {
  const { t } = useTranslation();
  const espace = useSession((s) => s.espace);
  const requete = useAvisRecus(espace);
  const premiere = requete.data?.pages[0];
  return (
    <>
      {premiere && premiere.note !== null && (
        <Moyenne note={premiere.note} nbAvis={premiere.meta.total} />
      )}
      <ListeAvis
        requete={requete}
        vide={
          <EtatVide icone="etoile" titre={t('avis.aucunRecu')} texte={t('avis.aucunRecuAide')} />
        }
        rendre={(avis) => <AvisDuProfil avis={avis} vuePar={espace} />}
      />
    </>
  );
}
