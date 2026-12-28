import { Injectable } from '@nestjs/common';

import { DomainEntityService } from '@node-c/core';

import { DataDBPostgresTournament } from '../../../../data/dbPostgres/entities/tournaments/tournaments.entity.js';
import { DataDBPostgresTournamentsService } from '../../../../data/dbPostgres/entities/tournaments/tournaments.service.js';

@Injectable()
export class DomainCoursePlatformDelegatedTournamentsService extends DomainEntityService<
  DataDBPostgresTournament,
  DataDBPostgresTournamentsService
> {
  constructor(dataEntityService: DataDBPostgresTournamentsService) {
    super(dataEntityService);
  }
}
