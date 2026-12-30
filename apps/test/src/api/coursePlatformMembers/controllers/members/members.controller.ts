import { Body, Controller, Injectable, Param, Post } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  APIEntityMethod,
  AccessControlContext,
  DefaultDtos
} from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { UserIdentifierField } from '../../../../common/definitions/common.definitions.js';
import { DataDBMember } from '../../../../data/db/entities/members/members.entity.js';
import { DomainCoursePlatformMembersAuthenticationManagerService } from '../../../../domain/coursePlatformMembers/services/authenticationManager/authenticationManager.service.js';
import { DomainCoursePlatformMembersMembersService } from '../../../../domain/coursePlatformMembers/services/members/members.service.js';

import { APICoursePlatformMembersMembersAuthenticateDto } from './dto/authenticate.dto.js';

@AccessControlContext('CoursePlatformMembersEntityController')
@Injectable()
@Controller('members')
export class APICoursePlatformMembersMembersEntityController extends RESTAPIEntityController<
  DataDBMember,
  DomainCoursePlatformMembersMembersService,
  DefaultDtos<DataDBMember>
> {
  constructor(
    domainEntityService: DomainCoursePlatformMembersMembersService,
    protected domainAuthenticationManagerService: DomainCoursePlatformMembersAuthenticationManagerService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataDBMember>(),
      reflector,
      [APIEntityMethod.Find]
    );
  }

  @Post('auth/:authType')
  authenticate(
    @Body()
    body: APICoursePlatformMembersMembersAuthenticateDto,
    @Param()
    params: { authType: string }
  ): ReturnType<
    DomainCoursePlatformMembersAuthenticationManagerService['authenticate']
  > {
    return this.domainAuthenticationManagerService.authenticate({
      ...body,
      auth: { ...body.auth, type: params.authType },
      mainFilterField: UserIdentifierField.Email
    });
  }
}
