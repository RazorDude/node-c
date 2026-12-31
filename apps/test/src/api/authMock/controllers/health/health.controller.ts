import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Injectable,
  Query,
  Res,
  UseInterceptors
} from '@nestjs/common';

import { HTTPErrorInterceptor } from '@node-c/api-http';

import type { Response } from 'express';

import { Constants } from '../../../../common/definitions/common.constants.js';

@Injectable()
@Controller('health')
@UseInterceptors(HTTPErrorInterceptor)
export class APIAuthMockHealthController {
  @Get()
  check(
    @Query('fail') fail: string | undefined,
    @Res({ passthrough: true }) res: Response
  ): { ok: boolean } {
    res.setHeader('x-service-name', Constants.API_AUTH_MOCK_MODULE_NAME);
    if (fail === 'true') {
      throw new HttpException(
        {
          message: 'Auth mock health check failed.',
          statusCode: HttpStatus.SERVICE_UNAVAILABLE
        },
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }
    return { ok: true };
  }
}
