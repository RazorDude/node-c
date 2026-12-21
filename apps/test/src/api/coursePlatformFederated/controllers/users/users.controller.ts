import {
  Body,
  Controller,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Query,
  UseInterceptors,
  UsePipes
} from '@nestjs/common';

import {
  AccessControlContext,
  UpdatableValidationPipe
} from '@node-c/api-common';
import { HTTPErrorInterceptor } from '@node-c/api-http';
import {
  AppConfigDomainIAMAuthenticationStep,
  LoggerService
} from '@node-c/core';

import { UserIdentifierField } from '../../../../common/definitions/common.definitions.js';
import { DomainCoursePlatformFederatedAuthenticationManagerService } from '../../../../domain/coursePlatformFederated/services/authenticationManager/authenticationManager.service.js';

import { APICoursePlatformFederatedUsersAuthenticateDto } from './dto/authenticate.dto.js';
import { APICoursePlatformFederatedUsersAuthenticateOAuth2CallbackDto } from './dto/authenticateOAuth2Callback.dto.js';

@AccessControlContext('CoursePlatformUsersEntityController')
@Injectable()
@Controller('users')
@UseInterceptors(HTTPErrorInterceptor)
@UsePipes(UpdatableValidationPipe)
export class APICoursePlatformFederatedUsersEntityController {
  constructor(
    protected domainAuthenticationManagerService: DomainCoursePlatformFederatedAuthenticationManagerService,
    protected logger: LoggerService
  ) {}

  @Patch('auth/:authType')
  authenticateComplete(
    @Body()
    body: APICoursePlatformFederatedUsersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformFederatedAuthenticationManagerService['authenticate']
  > {
    return this.domainAuthenticationManagerService.authenticate({
      ...body,
      auth: { ...body.auth, type: params.authType },
      mainFilterField: UserIdentifierField.Email,
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }

  @Post('auth/:authType')
  authenticateInitiate(
    @Body()
    body: APICoursePlatformFederatedUsersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformFederatedAuthenticationManagerService['authenticate']
  > {
    return this.domainAuthenticationManagerService.authenticate({
      ...body,
      auth: { ...body.auth, type: params.authType },
      mainFilterField: UserIdentifierField.Email,
      step: AppConfigDomainIAMAuthenticationStep.Initiate
    });
  }

  @Get('auth/:authType')
  authenticateOAuth2Callback(
    @Query()
    query: APICoursePlatformFederatedUsersAuthenticateOAuth2CallbackDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformFederatedAuthenticationManagerService['authenticate']
  > {
    return this.domainAuthenticationManagerService.authenticate({
      auth: { ...query, type: params.authType },
      mainFilterField: UserIdentifierField.Email,
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }
}
