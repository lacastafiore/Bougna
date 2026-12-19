import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exporterCsv } from './partage.android';

const { ecrits, lancer, partager } = vi.hoisted(() => ({
  ecrits: new Map<string, string>(),
  lancer: vi.fn(),
  partager: vi.fn(),
}));
vi.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    uri: string;
    contentUri: string;
    constructor(...parties: string[]) {
      this.uri = parties.join('/');
      this.contentUri = `content://${this.uri}`;
    }
    write(contenu: string) {
      ecrits.set(this.uri, contenu);
    }
  },
}));
vi.mock('expo-intent-launcher', () => ({
  ResultCode: { Success: -1 },
  startActivityAsync: lancer,
}));
vi.mock('expo-sharing', () => ({ shareAsync: partager }));

describe('export sur Android', () => {
  beforeEach(() => {
    ecrits.clear();
    lancer.mockReset();
  });

  it('écrit le relevé là où l’utilisateur a choisi', async () => {
    lancer.mockResolvedValue({ resultCode: -1, data: 'content://documents/1' });
    expect(await exporterCsv('enregistrer', 'v.csv', 'a;b')).toBe('fait');
    expect([...ecrits]).toEqual([['content://documents/1', 'a;b']]);
  });

  it('n’écrit rien si l’utilisateur renonce', async () => {
    lancer.mockResolvedValue({ resultCode: 0 });
    expect(await exporterCsv('enregistrer', 'v.csv', 'a;b')).toBe('annule');
    expect(ecrits.size).toBe(0);
  });

  it('ouvre le fichier, ou signale qu’aucune application ne le peut', async () => {
    lancer.mockResolvedValueOnce({ resultCode: 0 });
    expect(await exporterCsv('ouvrir', 'v.csv', 'a;b')).toBe('fait');
    expect(lancer).toHaveBeenCalledWith('android.intent.action.VIEW', {
      data: 'content://cache/v.csv',
      type: 'text/csv',
      flags: 1,
    });
    lancer.mockRejectedValue(new Error('No Activity found'));
    expect(await exporterCsv('ouvrir', 'v.csv', 'a;b')).toBe('sans_application');
  });
});
