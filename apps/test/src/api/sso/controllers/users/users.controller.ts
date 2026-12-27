import {
  Body,
  Controller,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Put,
  Query
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, DefaultDtos } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { AppConfigDomainIAMAuthenticationStep } from '@node-c/core';

import { UserIdentifierField } from '../../../../common/definitions/common.definitions.js';
import { DataDBUsersDataEntityServiceData } from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DomainIAMAuthenticationManagerService } from '../../../../domain/iam/services/authenticationManager/authenticationManager.service.js';
import { DomainIAMUsersDomainEntityServiceData } from '../../../../domain/iam/services/users/users.definitions.js';
import { DomainIAMUsersService } from '../../../../domain/iam/services/users/users.service.js';

import { SSOUsersAuthenticateDto } from './dto/authenticate.dto.js';
import { SSOUsersAuthenticateOAuth2CallbackDto } from './dto/authenticateOAuth2Callback.dto.js';
import { SSOUsersRenewTokensDto } from './dto/renewTokens.dto.js';

/**
 * This controller is part of the authentication setup as a provider. Its authentication endpoints are used either
 * in standalone mode or as the provider endpoints for other node-c apps' authentication (consumers).
 */
@Injectable()
@Controller('users')
export class SSOUsersEntityController extends RESTAPIEntityController<
  DataDBUser,
  DomainIAMUsersService,
  DefaultDtos<DataDBUser>,
  DomainIAMUsersDomainEntityServiceData<DataDBUser>,
  DataDBUsersDataEntityServiceData<DataDBUser>
> {
  constructor(
    domainEntityService: DomainIAMUsersService,
    protected domainAuthenticationManagerService: DomainIAMAuthenticationManagerService,
    reflector: Reflector
  ) {
    super(domainEntityService, {}, reflector, [
      APIEntityMethod.Find,
      APIEntityMethod.FindOne
    ]);
  }

  @Patch('auth/:authType')
  authenticateComplete(
    @Body()
    body: SSOUsersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<DomainIAMAuthenticationManagerService['authenticate']> {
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
    body: SSOUsersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<DomainIAMAuthenticationManagerService['authenticate']> {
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
    query: SSOUsersAuthenticateOAuth2CallbackDto,
    @Param()
    params: { authType: string }
  ): ReturnType<DomainIAMAuthenticationManagerService['authenticate']> {
    return this.domainAuthenticationManagerService.authenticate({
      auth: { ...query, type: params.authType },
      mainFilterField: UserIdentifierField.Email,
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }

  @Put('tokens')
  renewTokens(
    @Body()
    body: SSOUsersRenewTokensDto
  ): ReturnType<DomainIAMAuthenticationManagerService['renewTokens']> {
    return this.domainAuthenticationManagerService.renewTokens(body);
  }
}
