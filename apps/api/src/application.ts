import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_PREFIX } from '@bougna/shared';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { tracer } from './commun/requete';
import { ENV, type Env } from './config/env';
import { retenirHote } from './stockage/hote';

/** Réglages HTTP communs au démarrage et aux tests d'intégration. */
export function configurer(app: NestExpressApplication): Env {
  const env = app.get<Env>(ENV);
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(tracer);
  if (env.NODE_ENV === 'development') app.use(retenirHote);
  app.use(helmet());
  app.use(cookieParser());
  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
  app.enableCors({
    origin: env.CORS_ORIGINS,
    credentials: true,
    exposedHeaders: ['X-Trace-Id', 'Retry-After'],
  });
  app.enableShutdownHooks();

  const configOpenApi = new DocumentBuilder()
    .setTitle('API Bougna')
    .setDescription('Contrat entre le backend et les applications mobile et admin.')
    .setVersion('1')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, configOpenApi));
  return env;
}
