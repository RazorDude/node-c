import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  APIEntityMethod,
  AccessControlContext,
  type DefaultDtos
} from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { DataDefaultData, DomainEntityServiceDefaultData } from '@node-c/core';

import {
  DataDBUsersCreateUserData,
  DataDBUsersUpdateUserData
} from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DomainCoursePlatformDelegatedUsersService } from '../../../../domain/coursePlatformDelegated/services/users/users.service.js';

@AccessControlContext('CoursePlatformUsersEntityController')
@Injectable()
@Controller('users')
export class APICoursePlatformDelegatedUsersEntityController extends RESTAPIEntityController<
  DataDBUser,
  DomainCoursePlatformDelegatedUsersService,
  DefaultDtos<DataDBUser>,
  DomainEntityServiceDefaultData<DataDBUser>,
  DataDefaultData<DataDBUser> & {
    Create: DataDBUsersCreateUserData;
    Update: DataDBUsersUpdateUserData;
  }
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedUsersService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataDBUser>(),
      reflector,
      [APIEntityMethod.Find, APIEntityMethod.FindOne, APIEntityMethod.Update]
    );
  }
}
