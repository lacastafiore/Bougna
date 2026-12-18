import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { API_PREFIX } from '@bougna/shared';
import { AppModule } from './app.module';
import { chargerEnv } from './config/env';

async function demarrer(): Promise<void> {
  const env = chargerEnv();
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix(API_PREFIX.replace(/^\//, ''));
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true });

  const configOpenApi = new DocumentBuilder()
    .setTitle('API Bougna')
    .setDescription('Contrat entre le backend et les applications mobile et admin.')
    .setVersion('1')
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, configOpenApi));

  await app.listen(env.API_PORT);
  Logger.log(`API prête sur http://localhost:${env.API_PORT}${API_PREFIX}`, 'Bootstrap');
}

void demarrer();
