import { Injectable } from '@nestjs/common';

import {
  DomainEntityService,
  DomainFindPrivateOptions,
  DomainFindResult
} from '@node-c/core';

import { DataCacheHashmapUserTournamentsProgressEntityService } from '../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.service.js';
import { DataDBPostgresTournament } from '../../../../data/dbPostgres/entities/tournaments/tournaments.entity.js';
import { DataDBPostgresTournamentsService } from '../../../../data/dbPostgres/entities/tournaments/tournaments.service.js';

import { DomainCoursePlatformDelegatedTournamentsFindJoinedOptions } from './tournaments.definitions.js';

@Injectable()
export class DomainCoursePlatformDelegatedTournamentsService extends DomainEntityService<
  DataDBPostgresTournament,
  DataDBPostgresTournamentsService
> {
  constructor(
    dataEntityService: DataDBPostgresTournamentsService,
    protected userTournamentsProgressService: DataCacheHashmapUserTournamentsProgressEntityService
  ) {
    super(dataEntityService);
  }

  async findJoined(
    options: DomainCoursePlatformDelegatedTournamentsFindJoinedOptions,
    privateOptions?: DomainFindPrivateOptions
  ): Promise<DomainFindResult<DataDBPostgresTournament>> {
    const { filters, ...findOptions } = options;
    const { items: progressItems } =
      await this.userTournamentsProgressService.find({
        filters,
        findAll: true
      });
    return await this.find(
      {
        ...findOptions,
        filters: { id: progressItems.map((item) => item.tournamentId) }
      },
      privateOptions
    );
  }
}
