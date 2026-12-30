import { FindDto, dtoTransformNumber } from '@node-c/api-common';

import { Transform, Type } from 'class-transformer';
import { IsDefined, IsNumber, IsObject, ValidateNested } from 'class-validator';

import { DomainCoursePlatformDelegatedTournamentsFindJoinedOptions } from '../../../../../domain/coursePlatformDelegated/services/tournaments/tournaments.definitions.js';

export class APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto {
  [fieldName: string]: unknown;

  @IsDefined()
  @IsNumber()
  @Transform(dtoTransformNumber)
  userId: number;
}

export class APICoursePlatformDelegatedTournamentsFindJoinedDto
  extends FindDto
  implements DomainCoursePlatformDelegatedTournamentsFindJoinedOptions
{
  @IsDefined()
  @IsObject()
  @Type(() => APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto)
  @ValidateNested()
  declare filters: APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto;
}
