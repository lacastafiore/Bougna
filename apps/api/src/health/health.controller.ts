import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/gardes';

@ApiTags('santé')
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  @ApiOkResponse({ description: "L'API répond." })
  verifier(): { status: 'ok'; date: string } {
    return { status: 'ok', date: new Date().toISOString() };
  }
}
