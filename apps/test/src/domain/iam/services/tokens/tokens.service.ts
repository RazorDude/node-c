import { Injectable } from '@nestjs/common';
import {
  DataDefaultData,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  DomainMethod
} from '@node-c/core';

import { DataCacheAuthToken } from '../../../../data/cacheAuth/entities/tokens/tokens.entity.js';
import { DataCacheAuthTokensEntityService } from '../../../../data/cacheAuth/entities/tokens/tokens.service.js';

@Injectable()
export class DomainIAMTokensService extends DomainEntityService<
  DataCacheAuthToken,
  DataCacheAuthTokensEntityService,
  DomainEntityServiceDefaultData<DataCacheAuthToken>,
  undefined,
  DataDefaultData<DataCacheAuthToken>
> {
  constructor(dataEntityService: DataCacheAuthTokensEntityService) {
    super(dataEntityService, [
      DomainMethod.Create,
      DomainMethod.Delete,
      DomainMethod.Find,
      DomainMethod.FindOne
    ]);
  }
}
