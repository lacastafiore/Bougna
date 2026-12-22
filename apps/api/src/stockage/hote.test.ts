import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import type { Env } from '../config/env';
import { retenirHote } from './hote';
import { StockageService } from './stockage.service';

const lien = (endpoint: string, hostname?: string) => {
  const stockage = new StockageService({
    S3_ENDPOINT: endpoint,
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY: 'cle',
    S3_SECRET_KEY: 'secret',
    S3_BUCKET_PRIVE: 'prive',
  } as Env);
  const signer = () => stockage.lienPrive('photo.webp');
  if (hostname === undefined) return signer();
  return new Promise<string>((resoudre, rejeter) => {
    retenirHote({ hostname } as Request, {} as Response, () => {
      signer().then(resoudre, rejeter);
    });
  });
};

describe('liens privés', () => {
  it('sont signés pour l’adresse par laquelle l’appareil joint l’ordinateur', async () => {
    const local = 'http://localhost:9000';
    expect(await lien(local, '192.168.1.20')).toMatch(/^http:\/\/192\.168\.1\.20:9000\/prive\//);
    expect(await lien(local, 'localhost')).toMatch(/^http:\/\/localhost:9000\/prive\//);
    expect(await lien(local)).toMatch(/^http:\/\/localhost:9000\/prive\//);
  });

  it('gardent l’adresse du stockage en ligne', async () => {
    expect(await lien('https://stockage.test', 'api.test')).toMatch(/^https:\/\/stockage\.test\//);
  });
});
