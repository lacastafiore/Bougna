import { Redirect, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/api/session';
import { Conversation } from '@/ecrans/Conversation';

/** « id » est celui de la réservation. */
export default function PageConversation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const connecte = useSession((s) => s.statut === 'connecte');
  if (!connecte) return <Redirect href="/messages" />;
  // La clé vide le brouillon et les fenêtres en passant à une autre conversation.
  return <Conversation key={id} id={id} />;
}
