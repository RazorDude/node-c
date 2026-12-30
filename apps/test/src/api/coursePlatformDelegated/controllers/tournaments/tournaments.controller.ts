import { Controller, Get, Injectable, Query, Req } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import {
  APIEntityMethod,
  AccessControlContext,
  FindAdditionalServiceOptionsOverridesDto
} from '@node-c/api-common';
import { type RequestWithLocals } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { DomainFindResult } from '@node-c/core';

import { DataDBPostgresTournament } from '../../../../data/dbPostgres/entities/tournaments/tournaments.entity.js';
import { BaseDomainCoursePlatformDelegatedTournamentsService } from '../../../../domain/coursePlatformDelegated/services/tournaments/base.tournaments.service.js';

import {
  APICoursePlatformDelegatedTournamentsFindJoinedDto,
  APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto
} from './dto/findJoined.dto.js';

@AccessControlContext('CoursePlatformTournamentsEntityController')
@Injectable()
@Controller('tournaments')
export class APICoursePlatformDelegatedTournamentsEntityController extends RESTAPIEntityController<
  DataDBPostgresTournament,
  BaseDomainCoursePlatformDelegatedTournamentsService
> {
  constructor(
    domainEntityService: BaseDomainCoursePlatformDelegatedTournamentsService,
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

  @Get('joined')
  async findJoined(
    @Query() query: APICoursePlatformDelegatedTournamentsFindJoinedDto,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainFindResult<DataDBPostgresTournament>> {
    return await this.domainEntityService.findJoined(
      await this.processNestedValidations<APICoursePlatformDelegatedTournamentsFindJoinedDto>(
        query,
        {
          dto: APICoursePlatformDelegatedTournamentsFindJoinedDto,
          dtoType: 'query',
          filtersDto: APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto,
          optionsOverridesByServiceDto: FindAdditionalServiceOptionsOverridesDto
        }
      ),
      this.getPrivateOptions(req)
    );
  }
}
