import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthController } from './auth/auth.controller';
import { EmailController } from './auth/email.controller';
import { EmailService } from './auth/email.service';
import { AuthService } from './auth/auth.service';
import {
  AgentsDoubleAuthentificationController,
  DoubleAuthentificationController,
} from './auth/double-authentification.controller';
import { DoubleAuthentificationService } from './auth/double-authentification.service';
import { AuthGuard } from './auth/gardes';
import { DUREE_ACCES_SECONDES, JetonsService } from './auth/jetons.service';
import { OtpService } from './auth/otp.service';
import { ReponseSessionService } from './auth/reponse-session.service';
import { AdminAvisController, AvisController } from './avis/avis.controller';
import { AvisService } from './avis/avis.service';
import { ModerationAvisService } from './avis/moderation-avis.service';
import { ChiffrementService } from './commun/chiffrement';
import { FiltreErreurs } from './commun/filtre-erreurs';
import { LimiteurGuard, LimiteurService } from './commun/limiteur';
import { chargerEnv, ENV, type Env } from './config/env';
import { HealthController } from './health/health.controller';
import { EcheancesService } from './kyc/echeances.service';
import { KycController } from './kyc/kyc.controller';
import { KycService } from './kyc/kyc.service';
import { AdminLitigesService } from './litiges/admin-litiges.service';
import { AdminLitigesController, LitigesController } from './litiges/litiges.controller';
import { AvertissementsService } from './litiges/avertissements.service';
import { LitigesService } from './litiges/litiges.service';
import { MessagerieController, SignalementsController } from './messagerie/messagerie.controller';
import { MessagerieService } from './messagerie/messagerie.service';
import { SignalementsService } from './messagerie/signalements.service';
import { EnvoisService } from './notifications/envois.service';
import { Messager, MessagerSimule } from './notifications/messager';
import { ModelesController } from './notifications/modeles.controller';
import { ModelesService } from './notifications/modeles.service';
import { NotificationsController } from './notifications/notifications.controller';
import { MessagerExpo } from './notifications/expo-push';
import { RecusPushService } from './notifications/recus-push.service';
import { MessagerResend } from './notifications/resend';
import { WebhookResendController } from './notifications/webhook-resend.controller';
import { NotificationsService } from './notifications/notifications.service';
import { PaiementsController, WebhooksController } from './paiements/paiements.controller';
import { PaiementsService } from './paiements/paiements.service';
import { PaymentProvider } from './paiements/prestataire';
import { PrestataireMock } from './paiements/prestataire-mock';
import { RemboursementsService } from './paiements/remboursements.service';
import { ConfigController } from './parametres/config.controller';
import { ParametresService } from './parametres/parametres.service';
import { ReglagesController } from './parametres/reglages.controller';
import { PrismaService } from './prisma/prisma.service';
import { AdminReservationsController } from './reservations/admin-reservations.controller';
import { AbsencesService } from './reservations/absences.service';
import { AutresVehiculesService } from './reservations/autres-vehicules.service';
import { RemplacementsService } from './reservations/remplacements.service';
import { AdminReservationsService } from './reservations/admin-reservations.service';
import { PresentationReservationService } from './reservations/presentation-reservation.service';
import {
  ReservationsController,
  ReservationsLoueurController,
} from './reservations/reservations.controller';
import { EtatsDesLieuxService } from './reservations/etats-des-lieux.service';
import { ReservationsService } from './reservations/reservations.service';
import { TraitementsService } from './reservations/traitements.service';
import { RelevesService } from './statistiques/releves.service';
import { StatistiquesController } from './statistiques/statistiques.controller';
import { TableauDeBordService } from './statistiques/tableau-de-bord.service';
import { StockageService } from './stockage/stockage.service';
import { DocumentsService } from './utilisateurs/documents.service';
import { AgentsController } from './utilisateurs/agents.controller';
import { AgentsService } from './utilisateurs/agents.service';
import { MoiController } from './utilisateurs/moi.controller';
import { SuppressionController } from './utilisateurs/suppression.controller';
import { SuppressionService } from './utilisateurs/suppression.service';
import { UtilisateursService } from './utilisateurs/utilisateurs.service';
import { AnnoncesController } from './vehicules/annonces.controller';
import { AnnoncesService } from './vehicules/annonces.service';
import { CalendrierService } from './vehicules/calendrier.service';
import { EcheancesVehiculesService } from './vehicules/echeances-vehicules.service';
import { MarquesController } from './vehicules/marques.controller';
import { MarquesService } from './vehicules/marques.service';
import { ModerationController } from './vehicules/moderation.controller';
import { ModerationService } from './vehicules/moderation.service';
import { PhotosService } from './vehicules/photos.service';
import { PresentationService } from './vehicules/presentation.service';
import { RechercheController } from './vehicules/recherche.controller';
import { RechercheService } from './vehicules/recherche.service';
import { MoyensService } from './versements/moyens.service';
import { FinanceController, RevenusController } from './versements/versements.controller';
import { VersementsService } from './versements/versements.service';

/** Services techniques, disponibles dans tous les modules. */
const socle = [
  { provide: ENV, useFactory: chargerEnv },
  {
    provide: Messager,
    inject: [ENV, ParametresService],
    useFactory: (env: Env, parametres: ParametresService): Messager => {
      const simule = new MessagerSimule(env);
      if (env.NODE_ENV === 'test') return simule;
      // Chaque messager passe au suivant ce qu'il n'envoie pas.
      const push = env.PUSH_ACTIF === 'oui' ? new MessagerExpo(env, simule) : simule;
      if (!env.RESEND_API_KEY) return push;
      return new MessagerResend(env, push, async () => (await parametres.lire())['contact.email']);
    },
  },
  PrismaService,
  ParametresService,
  LimiteurService,
  StockageService,
  EnvoisService,
  RecusPushService,
  NotificationsService,
  ChiffrementService,
  { provide: PaymentProvider, useClass: PrestataireMock },
];

@Global()
@Module({ providers: socle, exports: socle })
class SocleModule {}

@Module({
  controllers: [MoiController, AgentsController],
  providers: [UtilisateursService, DocumentsService, AgentsService],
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
  controllers: [
    AuthController,
    EmailController,
    DoubleAuthentificationController,
    AgentsDoubleAuthentificationController,
  ],
  providers: [
    AuthService,
    DoubleAuthentificationService,
    EmailService,
    JetonsService,
    OtpService,
    ReponseSessionService,
  ],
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
  controllers: [AnnoncesController, MarquesController, ModerationController, RechercheController],
  providers: [
    AnnoncesService,
    PhotosService,
    CalendrierService,
    PresentationService,
    MarquesService,
    ModerationService,
    RechercheService,
    EcheancesVehiculesService,
  ],
  exports: [PresentationService, RechercheService],
})
class VehiculesModule {}

@Module({
  controllers: [PaiementsController, WebhooksController],
  providers: [PaiementsService, RemboursementsService],
  exports: [PaiementsService, RemboursementsService],
})
class PaiementsModule {}

@Module({
  imports: [PaiementsModule],
  controllers: [RevenusController, FinanceController],
  providers: [VersementsService, MoyensService],
  exports: [VersementsService],
})
class VersementsModule {}

@Module({
  imports: [UtilisateursModule, VehiculesModule, PaiementsModule, VersementsModule],
  controllers: [ReservationsController, ReservationsLoueurController, AdminReservationsController],
  providers: [
    ReservationsService,
    AutresVehiculesService,
    RemplacementsService,
    EtatsDesLieuxService,
    AbsencesService,
    AdminReservationsService,
    PresentationReservationService,
    TraitementsService,
  ],
  exports: [ReservationsService, PresentationReservationService],
})
class ReservationsModule {}

@Module({
  imports: [UtilisateursModule, ReservationsModule],
  controllers: [LitigesController, AdminLitigesController],
  providers: [LitigesService, AdminLitigesService, AvertissementsService],
})
class LitigesModule {}

@Module({
  imports: [ReservationsModule],
  controllers: [AvisController, AdminAvisController],
  providers: [AvisService, ModerationAvisService],
})
class AvisModule {}

@Module({
  imports: [ReservationsModule],
  controllers: [MessagerieController, SignalementsController],
  providers: [MessagerieService, SignalementsService],
})
class MessagerieModule {}

@Module({
  controllers: [StatistiquesController],
  providers: [TableauDeBordService, RelevesService],
})
class StatistiquesModule {}

@Module({ controllers: [ModelesController], providers: [ModelesService] })
class ModelesModule {}

@Module({
  imports: [AuthModule],
  controllers: [SuppressionController],
  providers: [SuppressionService],
})
class SuppressionModule {}

@Module({
  imports: [
    ScheduleModule.forRoot(),
    SocleModule,
    AuthModule,
    UtilisateursModule,
    KycModule,
    VehiculesModule,
    PaiementsModule,
    VersementsModule,
    ReservationsModule,
    LitigesModule,
    AvisModule,
    MessagerieModule,
    StatistiquesModule,
    ModelesModule,
    SuppressionModule,
  ],
  controllers: [
    HealthController,
    ConfigController,
    ReglagesController,
    NotificationsController,
    WebhookResendController,
  ],
  providers: [
    { provide: APP_FILTER, useClass: FiltreErreurs },
    // Dans cet ordre : limitation de débit, puis connexion et rôles.
    { provide: APP_GUARD, useClass: LimiteurGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
