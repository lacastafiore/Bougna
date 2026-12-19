import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthGuard } from './auth/gardes';
import { DUREE_ACCES_SECONDES, JetonsService } from './auth/jetons.service';
import { OtpService } from './auth/otp.service';
import { FiltreErreurs } from './commun/filtre-erreurs';
import { LimiteurGuard, LimiteurService } from './commun/limiteur';
import { chargerEnv, ENV, type Env } from './config/env';
import { HealthController } from './health/health.controller';
import { EcheancesService } from './kyc/echeances.service';
import { KycController } from './kyc/kyc.controller';
import { KycService } from './kyc/kyc.service';
import { Messager, MessagerSimule } from './notifications/messager';
import { NotificationsService } from './notifications/notifications.service';
import { ConfigController } from './parametres/config.controller';
import { ParametresService } from './parametres/parametres.service';
import { PrismaService } from './prisma/prisma.service';
import { StockageService } from './stockage/stockage.service';
import { DocumentsService } from './utilisateurs/documents.service';
import { MoiController } from './utilisateurs/moi.controller';
import { UtilisateursService } from './utilisateurs/utilisateurs.service';

import { AnnoncesController } from './vehicules/annonces.controller';
import { AnnoncesService } from './vehicules/annonces.service';
import { CalendrierService } from './vehicules/calendrier.service';
import { EcheancesVehiculesService } from './vehicules/echeances-vehicules.service';
import { ModerationController } from './vehicules/moderation.controller';
import { ModerationService } from './vehicules/moderation.service';
import { PhotosService } from './vehicules/photos.service';
import { PresentationService } from './vehicules/presentation.service';
import { RechercheController } from './vehicules/recherche.controller';
import { RechercheService } from './vehicules/recherche.service';

/** Services techniques, disponibles dans tous les modules. */
const socle = [
  { provide: ENV, useFactory: chargerEnv },
  { provide: Messager, useClass: MessagerSimule },
  PrismaService,
  ParametresService,
  LimiteurService,
  StockageService,
  NotificationsService,
];

@Global()
@Module({ providers: socle, exports: socle })
class SocleModule {}

@Module({
  controllers: [MoiController],
  providers: [UtilisateursService, DocumentsService],
  exports: [UtilisateursService, DocumentsService],
})
class UtilisateursModule {}

@Module({
  imports: [
    UtilisateursModule,
    JwtModule.registerAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        secret: env.JWT_SECRET,
        signOptions: { expiresIn: DUREE_ACCES_SECONDES, algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JetonsService, OtpService],
  exports: [JetonsService],
})
class AuthModule {}

@Module({
  imports: [UtilisateursModule],
  controllers: [KycController],
  providers: [KycService, EcheancesService],
})
class KycModule {}

@Module({
  imports: [UtilisateursModule],
  controllers: [AnnoncesController, ModerationController, RechercheController],
  providers: [
    AnnoncesService,
    PhotosService,
    CalendrierService,
    PresentationService,
    ModerationService,
    RechercheService,
    EcheancesVehiculesService,
  ],
})
class VehiculesModule {}

@Module({
  imports: [
    ScheduleModule.forRoot(),
    SocleModule,
    AuthModule,
    UtilisateursModule,
    KycModule,
    VehiculesModule,
  ],
  controllers: [HealthController, ConfigController],
  providers: [
    { provide: APP_FILTER, useClass: FiltreErreurs },
    // Dans cet ordre : limitation de débit, puis connexion et rôles.
    { provide: APP_GUARD, useClass: LimiteurGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
