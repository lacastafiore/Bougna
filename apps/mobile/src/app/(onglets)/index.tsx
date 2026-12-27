import { Redirect } from 'expo-router';
import { useSession } from '@/api/session';

/** L'accueil du client est la recherche, celui du loueur ses annonces. */
export default function Accueil() {
  const loueur = useSession((s) => s.espace === 'loueur');
  return <Redirect href={loueur ? '/annonces' : '/recherche'} />;
}
