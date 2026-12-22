import { useTranslation } from 'react-i18next';
import { useReferentiels } from '@/api/location';
import { ListeDeroulante } from '@/composants/ListeDeroulante';
import { Texte } from '@/composants/Texte';
import { Contact } from './Contact';

/** Liste déroulante des marques, tenue à jour par l'administrateur de Bougna. */
export function ChoixMarque({
  valeur,
  erreur,
  fige,
  onChange,
}: {
  valeur: string;
  erreur?: string;
  fige: boolean;
  onChange: (marque: string) => void;
}) {
  const { t } = useTranslation();
  const noms = (useReferentiels().data?.marques ?? []).map(({ nom }) => nom);
  // Une marque masquée depuis reste affichée sur les annonces qui l'ont déjà.
  const visibles = valeur && !noms.includes(valeur) ? [valeur, ...noms] : noms;
  return (
    <ListeDeroulante
      libelle={t('formulaireAnnonce.marque')}
      textes={{
        titre: t('marque.titre'),
        choisir: t('marque.choisir'),
        chercher: t('marque.chercher'),
        aucun: t('marque.aucune'),
      }}
      options={visibles.map((nom) => ({ valeur: nom, libelle: nom }))}
      valeur={valeur || undefined}
      erreur={erreur}
      fige={fige}
      pied={
        <>
          <Texte variante="petit">{t('marque.absente')}</Texte>
          <Contact />
        </>
      }
      onChange={(marque) => marque !== undefined && onChange(marque)}
    />
  );
}
