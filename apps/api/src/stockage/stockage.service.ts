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

/** Fichiers privés (KYC) : jamais d'accès direct, seulement des liens signés. */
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

  /** Nettoyage après un échec : une erreur ici ne doit pas masquer la première. */
  async supprimerPrive(cle: string): Promise<void> {
    try {
      await this.s3.send(new DeleteObjectCommand({ Bucket: this.env.S3_BUCKET_PRIVE, Key: cle }));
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
