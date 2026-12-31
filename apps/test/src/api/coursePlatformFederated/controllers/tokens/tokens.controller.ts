import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  UseInterceptors,
  UsePipes
} from '@nestjs/common';

import { UpdatableValidationPipe } from '@node-c/api-common';
import { HTTPErrorInterceptor } from '@node-c/api-http';

import { DomainCoursePlatformFederatedAuthorizationService } from '../../../../domain/coursePlatformFederated/services/authorization/authorization.service.js';

import { APICoursePlatformFederatedTokensIntrospectDto } from './dto/introspect.dto.js';

@Injectable()
@Controller('tokens')
@UseInterceptors(HTTPErrorInterceptor)
@UsePipes(UpdatableValidationPipe)
export class APICoursePlatformFederatedTokensController {
  constructor(
    protected authorizationService: DomainCoursePlatformFederatedAuthorizationService
  ) {}

  @Post('introspect')
  @HttpCode(HttpStatus.OK)
  introspect(
    @Body()
    body: APICoursePlatformFederatedTokensIntrospectDto
  ): ReturnType<
    DomainCoursePlatformFederatedAuthorizationService['authorizeBearer']
  > {
    return this.authorizationService.authorizeBearer({
      authToken: body.token
    });
  }
}
