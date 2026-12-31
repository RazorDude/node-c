import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataAuthMockUser } from '../../../../data/authMock/entities/users/users.entity.js';
import { DomainAuthMockUsersService } from '../../../../domain/authMock/services/users/users.service.js';

@Injectable()
@Controller('users')
export class APIAuthMockUsersEntityController extends RESTAPIEntityController<
  DataAuthMockUser,
  DomainAuthMockUsersService
> {
  constructor(
    domainEntityService: DomainAuthMockUsersService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataAuthMockUser>(),
      reflector,
      [APIEntityMethod.Find]
    );
  }
}
