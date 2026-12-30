import {
  DomainEntityService,
  DomainFindOptions,
  DomainFindPrivateOptions,
  DomainFindResult
} from '@node-c/core';

import { DataDBPostgresTournament } from '../../../../data/dbPostgres/entities/tournaments/tournaments.entity.js';
import { DataDBPostgresTournamentsService } from '../../../../data/dbPostgres/entities/tournaments/tournaments.service.js';

export abstract class BaseDomainCoursePlatformDelegatedTournamentsService extends DomainEntityService<
  DataDBPostgresTournament,
  DataDBPostgresTournamentsService
> {
  abstract findJoined(
    options: DomainFindOptions,
    privateOptions?: DomainFindPrivateOptions
  ): Promise<DomainFindResult<DataDBPostgresTournament>>;
}
