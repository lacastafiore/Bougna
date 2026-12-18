import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('santé')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ description: "L'API répond." })
  verifier(): { status: 'ok'; date: string } {
    return { status: 'ok', date: new Date().toISOString() };
  }
}
