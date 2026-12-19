import { applyDecorators, Injectable, PipeTransform } from '@nestjs/common';
import { ApiBody, ApiQuery, ApiResponse } from '@nestjs/swagger';
import { schemaErreurApi, schemaId } from '@bougna/shared';
import { z } from 'zod';
import { introuvable, invalide } from './erreurs';

type SchemaOpenApi =
  NonNullable<Parameters<typeof ApiBody>[0]> extends infer O
    ? O extends { schema: infer S }
      ? S
      : never
    : never;

function versOpenApi(schema: z.ZodType, io: 'input' | 'output'): SchemaOpenApi {
  const { $schema: _, ...json } = z.toJSONSchema(schema, {
    target: 'openapi-3.0',
    io,
    unrepresentable: 'any',
  });
  return json as SchemaOpenApi;
}

/** Valide une entrée avec un schéma partagé : HTTP 422 et la liste des champs en erreur. */
@Injectable()
export class ValidationZod<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(valeur: unknown): z.output<T> {
    const resultat = this.schema.safeParse(valeur ?? {});
    if (resultat.success) return resultat.data;
    throw invalide(
      'DONNEES_INVALIDES',
      'Certaines informations sont invalides.',
      resultat.error.issues.map(({ path, message }) => ({ champ: path.join('.'), message })),
    );
  }
}

/** Un identifiant mal formé ne peut correspondre à rien : HTTP 404. */
@Injectable()
export class IdPipe implements PipeTransform<string, string> {
  transform(valeur: string): string {
    if (!schemaId.safeParse(valeur).success) throw introuvable('Ressource introuvable.');
    return valeur;
  }
}

export const ApiCorps = (schema: z.ZodType) => ApiBody({ schema: versOpenApi(schema, 'input') });

export const ApiReponse = (status: number, schema: z.ZodType, description = 'Succès') =>
  ApiResponse({ status, description, schema: versOpenApi(schema, 'output') });

export const ApiErreurs = (...statuts: number[]) =>
  applyDecorators(
    ...statuts.map((status) =>
      ApiResponse({
        status,
        description: 'Erreur',
        schema: versOpenApi(schemaErreurApi, 'output'),
      }),
    ),
  );

/** Décrit chaque paramètre ?cle= d'un schéma objet. */
export function ApiFiltres(schema: z.ZodObject) {
  return applyDecorators(
    ...Object.entries(schema.shape).map(([name, champ]) =>
      ApiQuery({
        name,
        required: !(champ as z.ZodType).safeParse(undefined).success,
        schema: versOpenApi(champ as z.ZodType, 'output'),
      }),
    ),
  );
}
