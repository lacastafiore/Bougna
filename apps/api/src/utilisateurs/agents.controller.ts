import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type AjoutAgent,
  type ModificationAgent,
  type ReponseAgent,
  Role,
  schemaAjoutAgent,
  schemaModificationAgent,
  schemaReponseAgent,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { AgentsService } from './agents.service';

/** Comptes du back-office, gérés par l'administrateur seul (section 13). */
@ApiTags('back-office : agents')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.ADMIN)
@Controller('admin/agents')
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  @ApiReponse(200, schemaReponseAgent.array())
  lister(): Promise<ReponseAgent[]> {
    return this.agents.lister();
  }

  /** L'agent choisit ensuite son mot de passe par « mot de passe oublié ». */
  @Post()
  @ApiCorps(schemaAjoutAgent)
  @ApiReponse(201, schemaReponseAgent)
  @ApiErreurs(409, 422)
  ajouter(
    @Body(new ValidationZod(schemaAjoutAgent)) saisie: AjoutAgent,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseAgent> {
    return this.agents.ajouter(saisie, { id, ip });
  }

  /** Remplace les rôles ; une liste vide retire l'accès. */
  @Patch(':id')
  @ApiCorps(schemaModificationAgent)
  @ApiReponse(200, schemaReponseAgent)
  @ApiErreurs(404, 422)
  modifier(
    @Param('id', IdPipe) agentId: string,
    @Body(new ValidationZod(schemaModificationAgent)) saisie: ModificationAgent,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseAgent> {
    return this.agents.modifier(agentId, saisie, { id, ip });
  }
}
