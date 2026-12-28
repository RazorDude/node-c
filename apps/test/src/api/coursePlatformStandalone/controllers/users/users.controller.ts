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

import {
  APIEntityMethod,
  AccessControlContext,
  DefaultDtos
} from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';
import {
  AppConfigDomainIAMAuthenticationStep,
  DataDefaultData,
  DomainEntityServiceDefaultData
} from '@node-c/core';

import { UserIdentifierField } from '../../../../common/definitions/common.definitions.js';
import {
  DataDBUsersCreateUserData,
  DataDBUsersUpdateUserData
} from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DomainCoursePlatformStandaloneAuthenticationManagerService } from '../../../../domain/coursePlatformStandalone/services/authenticationManager/authenticationManager.service.js';
import { DomainCoursePlatformStandaloneUsersService } from '../../../../domain/coursePlatformStandalone/services/users/users.service.js';

import { APICoursePlatformStandaloneUsersAuthenticateDto } from './dto/authenticate.dto.js';
import { APICoursePlatformStandaloneUsersAuthenticateOAuth2CallbackDto } from './dto/authenticateOAuth2Callback.dto.js';
import { APICoursePlatformStandaloneUsersBulkCreateDto } from './dto/bulkCreate.dto.js';

@AccessControlContext('CoursePlatformUsersEntityController')
@Injectable()
@Controller('users')
export class APICoursePlatformStandaloneUsersEntityController extends RESTAPIEntityController<
  DataDBUser,
  DomainCoursePlatformStandaloneUsersService,
  DefaultDtos<DataDBUser>,
  DomainEntityServiceDefaultData<DataDBUser>,
  DataDefaultData<DataDBUser> & {
    Create: DataDBUsersCreateUserData;
    Update: DataDBUsersUpdateUserData;
  }
> {
  constructor(
    domainEntityService: DomainCoursePlatformStandaloneUsersService,
    protected domainAuthenticationManagerService: DomainCoursePlatformStandaloneAuthenticationManagerService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      {
        ...RESTAPIEntityController.getDefaultDtos<DataDBUser>(),
        bulkCreate: APICoursePlatformStandaloneUsersBulkCreateDto
      },
      reflector,
      [
        APIEntityMethod.BulkCreate,
        APIEntityMethod.Create,
        APIEntityMethod.Find,
        APIEntityMethod.FindOne,
        APIEntityMethod.Update
      ]
    );
  }

  @Patch('auth/:authType')
  authenticateComplete(
    @Body()
    body: APICoursePlatformStandaloneUsersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformStandaloneAuthenticationManagerService['authenticate']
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
    body: APICoursePlatformStandaloneUsersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformStandaloneAuthenticationManagerService['authenticate']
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
    query: APICoursePlatformStandaloneUsersAuthenticateOAuth2CallbackDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformStandaloneAuthenticationManagerService['authenticate']
  > {
    return this.domainAuthenticationManagerService.authenticate({
      auth: { ...query, type: params.authType },
      mainFilterField: UserIdentifierField.Email,
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
  }
}
