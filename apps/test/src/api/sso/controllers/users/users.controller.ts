import {
  Body,
  Controller,
  Get,
  Injectable,
  Param,
  Patch,
  Post,
  Query
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { DefaultDtos, RESTAPIEntityController } from '@node-c/api-rest';
import {
  AppConfigDomainIAMAuthenticationStep,
  LoggerService
} from '@node-c/core';

import { DataDBUsersDataEntityServiceData } from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DomainIAMAuthenticationManagerService } from '../../../../domain/iam/services/authenticationManager/authenticationManager.service.js';
import { DomainIAMUsersDomainEntityServiceData } from '../../../../domain/iam/services/users/users.definitions.js';
import { DomainIAMUsersService } from '../../../../domain/iam/services/users/users.service.js';

import { SSOUsersAuthenticateDto } from './dto/authenticate.dto.js';
import { SSOUsersAuthenticateOAuth2CallbackDto } from './dto/authenticateOAuth2Callback.dto.js';
import { SSOUsersAuthenticatePassthroughDto } from './dto/authenticatePassthrough.dto.js';

// TODO: create user (signup)
// TODO: logout
// TODO: separate endpoints for delegated and federated authentication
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
    logger: LoggerService,
    reflector: Reflector
  ) {
    super(domainEntityService, {}, logger, reflector, ['find', 'findOne']);
  }

  // Passthrough authentication (as a provider) - completion step. The passthrough routes must be declared before the
  // auth/:authType ones, since Express matches the routes in the order of their registration.
  @Patch('auth/passthrough')
  authenticateWithPassthroughComplete(
    @Body()
    body: SSOUsersAuthenticatePassthroughDto
  ): ReturnType<DomainIAMAuthenticationManagerService['authenticate']> {
    return this.domainAuthenticationManagerService.authenticate({
      ...body,
      auth: { ...body.auth, type: 'passthrough' },
      mainFilterField: 'email',
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }

  // Passthrough authentication (as a provider) - initiation step
  @Post('auth/passthrough')
  authenticateWithPassthroughInitiate(
    @Body()
    body: SSOUsersAuthenticatePassthroughDto
  ): ReturnType<DomainIAMAuthenticationManagerService['authenticate']> {
    return this.domainAuthenticationManagerService.authenticate({
      ...body,
      auth: { ...body.auth, type: 'passthrough' },
      mainFilterField: 'email',
      step: AppConfigDomainIAMAuthenticationStep.Initiate
    });
  }

  // Delegated or federated authentication - completion step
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
      mainFilterField: 'email',
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }

  // Delegated or federated authentication - initiation step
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
      mainFilterField: 'email',
      step: AppConfigDomainIAMAuthenticationStep.Initiate
    });
  }

  // Delegated authentication - completion step (direct oauth2 callbacks)
  @Get('auth/:authType')
  authenticateOAuth2Callback(
    @Query()
    query: SSOUsersAuthenticateOAuth2CallbackDto,
    @Param()
    params: { authType: string }
  ): ReturnType<DomainIAMAuthenticationManagerService['authenticate']> {
    return this.domainAuthenticationManagerService.authenticate({
      auth: { ...query, type: params.authType },
      mainFilterField: 'email',
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }
}
