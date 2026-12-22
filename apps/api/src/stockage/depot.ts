import { applyDecorators, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes } from '@nestjs/swagger';
import { invalide } from '../commun/erreurs';
import { TAILLE_MAX_OCTETS } from './fichiers';

/** Route qui reçoit un fichier dans le champ « fichier ». */
export const DepotFichier = (description: string, champs: Record<string, object> = {}) =>
  applyDecorators(
    UseInterceptors(
      FileInterceptor('fichier', { limits: { fileSize: TAILLE_MAX_OCTETS, files: 1, fields: 5 } }),
    ),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: ['fichier'],
        properties: { ...champs, fichier: { type: 'string', format: 'binary', description } },
      },
    }),
  );

export function exigerFichier(fichier: Express.Multer.File | undefined): Buffer {
  if (!fichier) throw invalide('FICHIER_MANQUANT', 'Ajoutez un fichier.');
  return fichier.buffer;
}
