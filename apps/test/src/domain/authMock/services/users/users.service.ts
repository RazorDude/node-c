import { Injectable } from '@nestjs/common';

import { DomainEntityService, DomainMethod } from '@node-c/core';

import { DataAuthMockUser } from '../../../../data/authMock/entities/users/users.entity.js';
import { DataAuthMockUsersService } from '../../../../data/authMock/entities/users/users.service.js';

@Injectable()
export class DomainAuthMockUsersService extends DomainEntityService<
  DataAuthMockUser,
  DataAuthMockUsersService
> {
  constructor(dataEntityService: DataAuthMockUsersService) {
    super(dataEntityService, [DomainMethod.Find]);
  }
}
