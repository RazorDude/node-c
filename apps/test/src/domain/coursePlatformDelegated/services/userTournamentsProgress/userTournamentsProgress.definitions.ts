import { DataCacheHashmapUserTournamentsProgress } from '../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.entity.js';

export type DomainCoursePlatformDelegatedUserTournamentsProgressBulkCreateItem =
  Partial<DataCacheHashmapUserTournamentsProgress> &
    Pick<DataCacheHashmapUserTournamentsProgress, 'tournamentId'>;
