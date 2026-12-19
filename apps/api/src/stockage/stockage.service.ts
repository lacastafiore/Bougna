import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ENV, type Env } from '../config/env';

const DUREE_LIEN_SECONDES = 5 * 60;

/**
 * Bucket privé (documents) : jamais d'accès direct, seulement des liens signés.
 * Bucket public (photos des annonces) : adresses permanentes.
 */
@Injectable()
export class StockageService {
  private readonly logger = new Logger('Stockage');
  private readonly s3: S3Client;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.s3 = new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
      forcePathStyle: true,
    });
  }

  async deposerPrive(cle: string, contenu: Buffer, type: string): Promise<void> {
    const { S3_CHIFFREMENT: chiffrement } = this.env;
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.env.S3_BUCKET_PRIVE,
        Key: cle,
        Body: contenu,
        ContentType: type,
        ...(chiffrement === 'aucun' ? {} : { ServerSideEncryption: chiffrement }),
      }),
    );
  }

  async deposerPublic(cle: string, contenu: Buffer, type: string): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.env.S3_BUCKET_PUBLIC,
        Key: cle,
        Body: contenu,
        ContentType: type,
        // La clé est unique : le contenu d'une adresse ne change jamais.
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  lienPublic(cle: string): string {
    const { S3_PUBLIC_URL: base, S3_ENDPOINT, S3_BUCKET_PUBLIC } = this.env;
    return `${(base ?? `${S3_ENDPOINT}/${S3_BUCKET_PUBLIC}`).replace(/\/$/, '')}/${cle}`;
  }

  supprimerPrive(cle: string): Promise<void> {
    return this.supprimer(this.env.S3_BUCKET_PRIVE, cle);
  }

  supprimerPublic(cle: string): Promise<void> {
    return this.supprimer(this.env.S3_BUCKET_PUBLIC, cle);
  }

  /** Nettoyage : une erreur ici ne doit pas masquer celle qui l'a déclenché. */
  private async supprimer(bucket: string, cle: string): Promise<void> {
    try {
      await this.s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: cle }));
    } catch (erreur) {
      this.logger.error(`Fichier orphelin ${cle} : ${String(erreur)}`);
    }
  }

  lienPrive(cle: string): Promise<string> {
    return getSignedUrl(
      this.s3,
      new GetObjectCommand({ Bucket: this.env.S3_BUCKET_PRIVE, Key: cle }),
      { expiresIn: DUREE_LIEN_SECONDES },
    );
  }
}
