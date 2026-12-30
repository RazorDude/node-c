import { FindDto, RewriteValidationOptions } from '@node-c/api-common';

import { IsDefined } from 'class-validator';

@RewriteValidationOptions({ whitelist: false })
export class APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto {
  [fieldName: string]: unknown;

  @IsDefined()
  userId: number | string;
}

export class APICoursePlatformDelegatedTournamentsFindJoinedDto extends FindDto {
  declare filters: APICoursePlatformDelegatedTournamentsFindJoinedFiltersDto;
}
