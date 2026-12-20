import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

/** Outils des commandes qui posent des questions (pnpm admin:…). */
interface Schema<T> {
  safeParse(
    valeur: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
}

/** Pose les questions une à une ; la frappe d'un mot de passe n'est pas affichée. */
export function ouvrirSaisie() {
  let masque = false;
  const sortie = new Writable({
    write(morceau: Buffer, _encodage, suite) {
      if (!masque) process.stdout.write(morceau);
      suite();
    },
  });
  const lecture = createInterface({
    input: process.stdin,
    output: sortie,
    terminal: true,
    historySize: 0,
  });
  const lignes = lecture[Symbol.asyncIterator]();

  const lire = async (question: string, secret = false): Promise<string> => {
    // Levé seulement ici : une frappe en avance après un mot de passe reste cachée.
    masque = false;
    lecture.setPrompt(question);
    lecture.prompt();
    masque = secret;
    const { value, done } = await lignes.next();
    if (secret) process.stdout.write('\n');
    if (done) throw new Error('Abandon : rien n’a changé.');
    return value;
  };

  /** Une réponse invalide est redemandée. */
  const demander = async <T>(question: string, schema: Schema<T>, secret = false): Promise<T> => {
    for (;;) {
      const resultat = schema.safeParse(await lire(question, secret));
      if (resultat.success) return resultat.data;
      console.log(`  ${resultat.error.issues[0]?.message ?? 'Réponse invalide'}`);
    }
  };

  return { lire, demander, fermer: () => lecture.close() };
}

/** Lance une commande : une erreur s'affiche en une phrase. */
export function lancer(commande: () => Promise<void>): void {
  const executer = async () => {
    if (!process.stdin.isTTY) {
      throw new Error('Cette commande pose des questions : lancez-la dans un terminal.');
    }
    await commande();
  };
  executer().catch((erreur: unknown) => {
    console.error(`\n${erreur instanceof Error ? erreur.message : String(erreur)}`);
    process.exitCode = 1;
  });
}
