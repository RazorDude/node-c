import {
  type EntitySchema,
  EntitySchemaColumnType,
  EntitySchemaColumnValidationType
} from '@node-c/data-redis';

import { Constants } from '../../../../common/definitions/common.constants.js';

import { DataCacheHashmapUserTournamentsProgressStatus } from './userTournamentsProgress.definitions.js';

export interface DataCacheHashmapUserTournamentsProgress {
  progress: number;
  status: DataCacheHashmapUserTournamentsProgressStatus;
  tournamentId: number;
  userId: number;
}

export const DataCacheHashmapUserTournamentsProgressEntitySchema: EntitySchema =
  {
    columns: {
      progress: {
        type: EntitySchemaColumnType.Integer,
        validationProperties: [
          {
            message: 'The progress in the tournament is required.',
            type: EntitySchemaColumnValidationType.IsDefined
          }
        ]
      },
      status: {
        type: EntitySchemaColumnType.String
      },
      tournamentId: {
        isInnerPrimary: true,
        type: EntitySchemaColumnType.Integer,
        validationProperties: [
          {
            message: 'The tournament of the progress is required.',
            type: EntitySchemaColumnValidationType.IsDefined
          }
        ]
      },
      userId: {
        primary: true,
        primaryOrder: 0,
        type: EntitySchemaColumnType.Integer
      }
    },
    isArray: true,
    name: 'userTournamentsProgress',
    nestedObjectContainerPath: 'tournaments.data',
    storeKey: Constants.DATA_CACHE_HASHMAP_USER_TOURNAMENTS_PROGRESS_STORE_KEY
  };
