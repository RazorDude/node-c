import { type GenericObject } from '@node-c/core';
import { type CountOptions } from '@node-c/data-redis';

import { IsDefined, IsObject } from 'class-validator';

export class APICoursePlatformDelegatedUserTournamentsProgressCountDto implements CountOptions {
  @IsDefined()
  @IsObject()
  filters: GenericObject;
}
