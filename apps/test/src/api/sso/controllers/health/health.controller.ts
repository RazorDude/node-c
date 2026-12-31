import {
  Controller,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  UseInterceptors
} from '@nestjs/common';

import { HTTPErrorInterceptor } from '@node-c/api-http';

@Injectable()
@Controller('health')
@UseInterceptors(HTTPErrorInterceptor)
export class SSOHealthController {
  @Post()
  @HttpCode(HttpStatus.OK)
  check(): { ok: boolean } {
    return { ok: true };
  }
}
