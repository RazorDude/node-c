import {
  BulkCreateDto,
  RewriteValidationOptions,
  dtoTransformRecordToMap
} from '@node-c/api-common';

import { Transform } from 'class-transformer';
import { IsInstance } from 'class-validator';

import { DataDBUser } from '../../../../../data/db/entities/users/users.entity.js';

@RewriteValidationOptions({ forbidNonWhitelisted: true })
export class APICoursePlatformStandaloneUsersBulkCreateDto extends BulkCreateDto<DataDBUser> {
  // the pipe turns the validated map back into a plain object, which must not be transformed again
  @IsInstance(Map)
  @Transform(dtoTransformRecordToMap, { toClassOnly: true })
  columnMapping: Map<string, string>;
}
