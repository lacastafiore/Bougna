import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import type { Env } from '../config/env';
import { retenirHote } from './hote';
import { StockageService } from './stockage.service';

const ouvrir = (endpoint: string, publique?: string) =>
  new StockageService({
    S3_ENDPOINT: endpoint,
    S3_ENDPOINT_PUBLIC: publique,
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY: 'cle',
    S3_SECRET_KEY: 'secret',
    S3_BUCKET_PRIVE: 'prive',
    S3_BUCKET_PUBLIC: 'public',
  } as Env);

const lien = (endpoint: string, hostname?: string) => {
  const stockage = ouvrir(endpoint);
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

  it('prennent l’adresse publique quand l’API joint le stockage par le réseau interne', async () => {
    const stockage = ouvrir('http://minio:9000', 'https://fichiers.test');
    expect(await stockage.lienPrive('piece.webp')).toMatch(
      /^https:\/\/fichiers\.test\/prive\/piece\.webp\?/,
    );
    expect(stockage.lienPublic('photo.webp')).toBe('https://fichiers.test/public/photo.webp');
  });
});
