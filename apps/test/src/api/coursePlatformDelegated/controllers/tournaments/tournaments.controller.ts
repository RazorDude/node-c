import { Controller, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { RESTAPIEntityController } from '@node-c/api-rest';

import { DataDBPostgresTournament } from '../../../../data/dbPostgres/entities/tournaments/tournaments.entity.js';
import { DomainCoursePlatformDelegatedTournamentsService } from '../../../../domain/coursePlatformDelegated/services/tournaments/tournaments.service.js';

@AccessControlContext('CoursePlatformTournamentsEntityController')
@Injectable()
@Controller('tournaments')
export class APICoursePlatformDelegatedTournamentsEntityController extends RESTAPIEntityController<
  DataDBPostgresTournament,
  DomainCoursePlatformDelegatedTournamentsService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedTournamentsService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      RESTAPIEntityController.getDefaultDtos<DataDBPostgresTournament>(),
      reflector,
      [
        APIEntityMethod.Create,
        APIEntityMethod.Delete,
        APIEntityMethod.Find,
        APIEntityMethod.FindOne,
        APIEntityMethod.Update
      ]
    );
  }
}
