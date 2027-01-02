import { Injectable } from '@nestjs/common';

import { IAMTokenManagerService as BaseIAMTokenManagerService } from '@node-c/domain-iam';

import { DataCacheStandaloneToken } from '../../../../data/cacheStandalone/entities/tokens/tokens.entity.js';
import { DomainCoursePlatformMembersTokensService } from '../tokens/tokens.service.js';

@Injectable()
export class DomainCoursePlatformMembersTokenManagerService extends BaseIAMTokenManagerService<DataCacheStandaloneToken> {
  constructor(
    domainTokensEntityService: DomainCoursePlatformMembersTokensService
  ) {
    super({}, domainTokensEntityService);
  }
}
