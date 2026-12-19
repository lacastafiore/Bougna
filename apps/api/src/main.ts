import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_PREFIX } from '@bougna/shared';
import { configurer } from './application';
import { AppModule } from './app.module';

async function demarrer(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Corps brut, nécessaire pour contrôler la signature des webhooks.
    rawBody: true,
  });
  const env = configurer(app);
  await app.listen(env.API_PORT);
  Logger.log(`API prête sur http://localhost:${env.API_PORT}${API_PREFIX}`, 'Bootstrap');
}

void demarrer();
