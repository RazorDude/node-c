import { Controller, Get, Injectable, Query, Req } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { APIEntityMethod, AccessControlContext } from '@node-c/api-common';
import { type RequestWithLocals } from '@node-c/api-http';
import { RESTAPIEntityController } from '@node-c/api-rest';
import { DomainBaseResult } from '@node-c/core';

import { DataCacheHashmapUserTournamentsProgress } from '../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.entity.js';
import { DomainCoursePlatformDelegatedUserTournamentsProgressService } from '../../../../domain/coursePlatformDelegated/services/userTournamentsProgress/userTournamentsProgress.service.js';

import { APICoursePlatformDelegatedUserTournamentsProgressCountDto } from './dto/count.dto.js';
import { APICoursePlatformDelegatedUserTournamentsProgressUpdateDto } from './dto/update.dto.js';

@AccessControlContext('CoursePlatformUserTournamentsProgressEntityController')
@Injectable()
@Controller('userTournamentsProgress')
export class APICoursePlatformDelegatedUserTournamentsProgressEntityController extends RESTAPIEntityController<
  DataCacheHashmapUserTournamentsProgress,
  DomainCoursePlatformDelegatedUserTournamentsProgressService
> {
  constructor(
    domainEntityService: DomainCoursePlatformDelegatedUserTournamentsProgressService,
    reflector: Reflector
  ) {
    super(
      domainEntityService,
      {
        ...RESTAPIEntityController.getDefaultDtos<DataCacheHashmapUserTournamentsProgress>(),
        update: APICoursePlatformDelegatedUserTournamentsProgressUpdateDto
      },
      reflector,
      [
        APIEntityMethod.BulkCreate,
        APIEntityMethod.Create,
        APIEntityMethod.Delete,
        APIEntityMethod.Find,
        APIEntityMethod.Update
      ]
    );
  }

  @Get('count')
  async count(
    @Query() query: APICoursePlatformDelegatedUserTournamentsProgressCountDto,
    @Req() req: RequestWithLocals<unknown>
  ): Promise<DomainBaseResult<number | undefined>> {
    return await this.domainEntityService.count(
      query,
      this.getPrivateOptions(req)
    );
  }
}
