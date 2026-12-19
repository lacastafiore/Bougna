import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exporterCsv } from './partage.android';

const { ecrits, pannes, lancer, partager } = vi.hoisted(() => ({
  ecrits: new Map<string, string>(),
  pannes: new Set<string>(),
  lancer: vi.fn(),
  partager: vi.fn(),
}));
vi.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  FileMode: { Truncate: 'wt' },
  File: class {
    uri: string;
    contentUri: string;
    constructor(...parties: string[]) {
      this.uri = parties.join('/');
      this.contentUri = `content://${this.uri}`;
    }
    write(contenu: string) {
      if (pannes.has('write')) throw new Error('write');
      ecrits.set(this.uri, contenu);
    }
    open() {
      if (pannes.has('open')) throw new Error('open');
      return {
        writeBytes: (octets: Uint8Array) =>
          ecrits.set(this.uri, new TextDecoder('utf-8', { ignoreBOM: true }).decode(octets)),
        close: () => undefined,
      };
    }
    delete() {
      ecrits.delete(this.uri);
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
    pannes.clear();
    lancer.mockReset();
  });

  it('écrit le relevé là où l’utilisateur a choisi', async () => {
    lancer.mockResolvedValue({ resultCode: -1, data: 'content://documents/1' });
    expect(await exporterCsv('enregistrer', 'v.csv', '\ufeffé;b')).toBe('fait');
    expect([...ecrits]).toEqual([['content://documents/1', '\ufeffé;b']]);
  });

  it('essaie une autre écriture, puis ne laisse pas de fichier vide', async () => {
    const alerte = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    lancer.mockResolvedValue({ resultCode: -1, data: 'content://documents/1' });
    pannes.add('open');
    expect(await exporterCsv('enregistrer', 'v.csv', 'a;b')).toBe('fait');
    expect([...ecrits]).toEqual([['content://documents/1', 'a;b']]);
    pannes.add('write');
    await expect(exporterCsv('enregistrer', 'v.csv', 'a;b')).rejects.toThrow('write');
    expect(ecrits.size).toBe(0);
    expect(alerte).toHaveBeenCalledOnce();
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
