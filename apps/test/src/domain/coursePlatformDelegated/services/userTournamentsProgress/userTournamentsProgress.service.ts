import { HttpStatus, Injectable } from '@nestjs/common';

import {
  ApplicationError,
  DataSaveOnConflict,
  DataUpdateResult,
  DomainBasePrivateOptions,
  DomainBaseResult,
  DomainBulkCreateOptions,
  DomainBulkCreatePrivateOptions,
  DomainBulkCreateResult,
  DomainCreateOptions,
  DomainCreatePrivateOptions,
  DomainCreateResult,
  DomainEntityService,
  DomainUpdateOptions,
  DomainUpdatePrivateOptions,
  DomainUpdateResult
} from '@node-c/core';
import {
  BulkCreateOptions,
  CountOptions,
  CountPrivateOptions
} from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheHashmapUserTournamentsProgressStatus } from '../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.definitions.js';
import { DataCacheHashmapUserTournamentsProgress } from '../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.entity.js';
import { DataCacheHashmapUserTournamentsProgressEntityService } from '../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.service.js';
import { DataDBPostgresTournamentsService } from '../../../../data/dbPostgres/entities/tournaments/tournaments.service.js';

import { DomainCoursePlatformDelegatedUserTournamentsProgressBulkCreateItem } from './userTournamentsProgress.definitions.js';

@Injectable()
export class DomainCoursePlatformDelegatedUserTournamentsProgressService extends DomainEntityService<
  DataCacheHashmapUserTournamentsProgress,
  DataCacheHashmapUserTournamentsProgressEntityService
> {
  constructor(
    dataEntityService: DataCacheHashmapUserTournamentsProgressEntityService,
    protected tournamentsService: DataDBPostgresTournamentsService
  ) {
    super(dataEntityService);
  }

  async bulkCreate(
    data: DomainCoursePlatformDelegatedUserTournamentsProgressBulkCreateItem[],
    options?: DomainBulkCreateOptions,
    privateOptions?: DomainBulkCreatePrivateOptions
  ): Promise<DomainBulkCreateResult<DataCacheHashmapUserTournamentsProgress>> {
    const items: Partial<DataCacheHashmapUserTournamentsProgress>[] = [];
    const tournamentIds: number[] = [];
    for (const item of data) {
      const { progress, tournamentId } = item;
      items.push({ ...item, status: this.getProgressStatus(progress) });
      tournamentIds.push(tournamentId);
    }
    const tournamentsCount = await this.tournamentsService.count({
      filters: { id: tournamentIds }
    });
    if (tournamentsCount !== tournamentIds.length) {
      throw new ApplicationError("Some of the tournaments don't exist.", {
        statusCode: HttpStatus.BAD_REQUEST
      });
    }
    const bulkCreateOptions: DomainBulkCreateOptions<BulkCreateOptions> = {
      ...options,
      onConflict: DataSaveOnConflict.DoNothing
    };
    return await super.bulkCreate(items, bulkCreateOptions, privateOptions);
  }

  async count(
    options: CountOptions,
    privateOptions?: CountPrivateOptions & DomainBasePrivateOptions
  ): Promise<DomainBaseResult<number | undefined>> {
    return {
      result: await this.dataEntityService.count(options, privateOptions)
    };
  }

  async create(
    data: Partial<DataCacheHashmapUserTournamentsProgress>,
    options?: DomainCreateOptions,
    privateOptions?: DomainCreatePrivateOptions
  ): Promise<DomainCreateResult<DataCacheHashmapUserTournamentsProgress>> {
    const { progress, tournamentId } = data;
    const tournamentsCount = await this.tournamentsService.count({
      filters: { id: tournamentId }
    });
    if (!tournamentsCount) {
      throw new ApplicationError(
        `The tournament ${tournamentId} doesn't exist.`,
        { statusCode: HttpStatus.BAD_REQUEST }
      );
    }
    return await super.create(
      { ...data, status: this.getProgressStatus(progress) },
      options,
      privateOptions
    );
  }

  protected getProgressStatus(
    progress: number | undefined
  ): DataCacheHashmapUserTournamentsProgressStatus {
    return progress ===
      Constants.DOMAIN_COURSE_PLATFORM_DELEGATED_TOURNAMENT_COMPLETED_PROGRESS
      ? DataCacheHashmapUserTournamentsProgressStatus.Completed
      : DataCacheHashmapUserTournamentsProgressStatus.InProgress;
  }

  async update(
    data: Partial<DataCacheHashmapUserTournamentsProgress>,
    options: DomainUpdateOptions,
    privateOptions?: DomainUpdatePrivateOptions
  ): Promise<DomainUpdateResult<DataCacheHashmapUserTournamentsProgress>> {
    const { dataEntityService, tournamentsService } = this;
    const { progress, tournamentId } = data;
    const { filters, returnData } = options;
    const updateData =
      typeof progress === 'undefined'
        ? data
        : { ...data, status: this.getProgressStatus(progress) };
    if (typeof tournamentId === 'undefined') {
      return await super.update(updateData, options, privateOptions);
    }
    const tournamentsCount = await tournamentsService.count({
      filters: { id: tournamentId }
    });
    if (!tournamentsCount) {
      throw new ApplicationError(
        `The tournament ${tournamentId} doesn't exist.`,
        { statusCode: HttpStatus.BAD_REQUEST }
      );
    }
    const { items: progressItems } = await dataEntityService.find({
      filters,
      findAll: true
    });
    const movedItems: DataCacheHashmapUserTournamentsProgress[] = [];
    for (const progressItem of progressItems) {
      movedItems.push({ ...progressItem, ...updateData });
    }
    return await dataEntityService.transaction(async (transactionId) => {
      await dataEntityService.delete({ filters, transactionId });
      const createdItems = await dataEntityService.bulkCreate(movedItems, {
        transactionId
      });
      const result: DataUpdateResult<DataCacheHashmapUserTournamentsProgress> =
        { count: createdItems.length };
      if (returnData) {
        result.items = createdItems;
      }
      return { result };
    });
  }
}
