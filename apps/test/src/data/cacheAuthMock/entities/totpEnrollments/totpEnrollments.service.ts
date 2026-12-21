import { Injectable } from '@nestjs/common';

import {
  RedisEntityRepositoryService,
  RedisEntityService
} from '@node-c/data-redis';

import { DataCacheAuthMockTOTPEnrollment } from './totpEnrollments.entity.js';

@Injectable()
export class DataCacheAuthMockTOTPEnrollmentsEntityService extends RedisEntityService<DataCacheAuthMockTOTPEnrollment> {
  constructor(
    repository: RedisEntityRepositoryService<DataCacheAuthMockTOTPEnrollment>
  ) {
    super(repository);
  }
}
