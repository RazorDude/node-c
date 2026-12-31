import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  Query,
  UseInterceptors
} from '@nestjs/common';

import { HTTPErrorInterceptor } from '@node-c/api-http';

import { DomainIAMHealthService } from '../../../../domain/iam/services/health/health.service.js';

@Injectable()
@Controller('health')
@UseInterceptors(HTTPErrorInterceptor)
export class SSOHealthController {
  constructor(protected domainHealthService: DomainIAMHealthService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  check(): { ok: boolean } {
    return { ok: true };
  }

  @Get('upstream')
  checkUpstream(@Query('fail') fail?: string): Promise<{
    ok: boolean;
    serviceName: string;
    status: number;
  }> {
    return this.domainHealthService.checkUpstream(fail === 'true');
  }
}
