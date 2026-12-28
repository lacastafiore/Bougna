import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exporterFichier } from './partage.android';

const { ecrits, choisir, lancer, pannes } = vi.hoisted(() => ({
  ecrits: new Map<string, unknown>(),
  choisir: vi.fn(),
  lancer: vi.fn(),
  pannes: { ecriture: false },
}));
vi.mock('expo-file-system', () => {
  class File {
    uri: string;
    contentUri: string;
    constructor(...parties: string[]) {
      this.uri = parties.join('/');
      this.contentUri = `content://${this.uri}`;
    }
    write(contenu: unknown) {
      if (pannes.ecriture) throw new Error('écriture');
      ecrits.set(this.uri, contenu);
    }
    delete() {
      ecrits.delete(this.uri);
    }
  }
  const dossier = {
    createFile: (nom: string) => {
      ecrits.set(`dossier/${nom}`, '');
      return new File('dossier', nom);
    },
  };
  return {
    File,
    Paths: { cache: 'cache' },
    Directory: {
      pickDirectoryAsync: async (depart: string) => {
        await choisir(depart);
        return dossier;
      },
    },
  };
});
vi.mock('expo-intent-launcher', () => ({ startActivityAsync: lancer }));
vi.mock('expo-sharing', () => ({ shareAsync: vi.fn() }));

const CSV = { nom: 'v.csv', type: 'text/csv', contenu: 'a;b' } as const;

describe('export sur Android', () => {
  beforeEach(() => {
    ecrits.clear();
    pannes.ecriture = false;
    choisir.mockReset();
    lancer.mockReset();
  });

  it('écrit le relevé dans le dossier choisi', async () => {
    expect(await exporterFichier('enregistrer', CSV)).toBe('fait');
    expect([...ecrits]).toEqual([['dossier/v.csv', 'a;b']]);
  });

  it('écrit un PDF sans le changer en texte', async () => {
    const contenu = new Uint8Array([37, 80, 68, 70, 255]);
    const pdf = { nom: 'r.pdf', type: 'application/pdf', contenu } as const;
    expect(await exporterFichier('enregistrer', pdf)).toBe('fait');
    expect(ecrits.get('dossier/r.pdf')).toBe(contenu);
  });

  it('n’écrit rien si l’utilisateur renonce', async () => {
    choisir.mockRejectedValue(new Error('The file picker was cancelled by the user'));
    expect(await exporterFichier('enregistrer', CSV)).toBe('annule');
    expect(ecrits.size).toBe(0);
  });

  it('ne laisse pas de fichier vide après un échec', async () => {
    const alerte = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    pannes.ecriture = true;
    await expect(exporterFichier('enregistrer', CSV)).rejects.toThrow('écriture');
    expect(ecrits.size).toBe(0);
    expect(alerte).toHaveBeenCalledOnce();
  });

  it('ouvre le fichier, ou signale qu’aucune application ne le peut', async () => {
    lancer.mockResolvedValueOnce({ resultCode: 0 });
    expect(await exporterFichier('ouvrir', CSV)).toBe('fait');
    expect(lancer).toHaveBeenCalledWith('android.intent.action.VIEW', {
      data: 'content://cache/v.csv',
      type: 'text/csv',
      flags: 1,
    });
    lancer.mockRejectedValue(new Error('No Activity found'));
    expect(await exporterFichier('ouvrir', CSV)).toBe('sans_application');
  });
});
