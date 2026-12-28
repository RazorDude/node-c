import { UpdateDto } from '@node-c/api-common';

import { Type } from 'class-transformer';
import {
  IsDefined,
  IsObject,
  IsOptional,
  ValidateNested
} from 'class-validator';

import { DataCacheHashmapUserTournamentsProgress } from '../../../../../data/cacheHashmap/entities/userTournamentsProgress/userTournamentsProgress.entity.js';

export class APICoursePlatformDelegatedUserTournamentsProgressUpdateDataDto {
  @IsOptional()
  declare progress?: number;

  @IsOptional()
  declare tournamentId?: number;
}

export class APICoursePlatformDelegatedUserTournamentsProgressUpdateDto extends UpdateDto<DataCacheHashmapUserTournamentsProgress> {
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformDelegatedUserTournamentsProgressUpdateDataDto)
  @ValidateNested()
  declare data: APICoursePlatformDelegatedUserTournamentsProgressUpdateDataDto;
}
