import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  APIEntityMethod,
  AccessControlContext,
  type DefaultDtos
} from '@node-c/api-common';
import { type RequestWithLocals } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import {
  DataDefaultData,
  DomainEntityServiceDefaultData,
  type DomainFindPrivateOptions,
  type GenericObject
} from '@node-c/core';

import {
  DataDBUsersCreateUserData,
  DataDBUsersUpdateUserData
} from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';
import { DomainCoursePlatformDelegatedUsersService } from '../../../../domain/coursePlatformDelegated/services/users/users.service.js';

import { APICoursePlatformDelegatedUsersFindDto } from './dto/find.dto.js';

@AccessControlContext('CoursePlatformUsersEntityController')
@Injectable()
@Controller('users')
export class APICoursePlatformDelegatedUsersEntityController extends RESTAPIEntityController<
  DataDBUser,
  DomainCoursePlatformDelegatedUsersService,
  Omit<DefaultDtos<DataDBUser>, 'Find'> & {
    Find: APICoursePlatformDelegatedUsersFindDto;
  },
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
      {
        ...RESTAPIEntityController.getDefaultDtos<DataDBUser>(),
        find: APICoursePlatformDelegatedUsersFindDto
      },
      reflector,
      [APIEntityMethod.Find, APIEntityMethod.FindOne, APIEntityMethod.Update]
    );
  }

  protected getPrivateOptions(
    req: RequestWithLocals<
      unknown,
      {
        withDeleted?: string;
        withDeletedPerRelation?: GenericObject;
      }
    >
  ): DomainFindPrivateOptions {
    return {
      ...super.getPrivateOptions(req),
      withDeleted: req.query.withDeleted === 'true',
      withDeletedPerRelation: req.query.withDeletedPerRelation
    };
  }
}
