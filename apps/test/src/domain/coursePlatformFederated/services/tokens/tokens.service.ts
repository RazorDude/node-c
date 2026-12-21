import { Injectable } from '@nestjs/common';

import {
  DataDefaultData,
  DomainEntityService,
  DomainEntityServiceDefaultData,
  DomainMethod
} from '@node-c/core';

import { DataCacheFederatedToken } from '../../../../data/cacheFederated/entities/tokens/tokens.entity.js';
import { DataCacheFederatedTokensEntityService } from '../../../../data/cacheFederated/entities/tokens/tokens.service.js';

@Injectable()
export class DomainCoursePlatformFederatedTokensService extends DomainEntityService<
  DataCacheFederatedToken,
  DataCacheFederatedTokensEntityService,
  DomainEntityServiceDefaultData<DataCacheFederatedToken>,
  undefined,
  DataDefaultData<DataCacheFederatedToken>
> {
  constructor(dataEntityService: DataCacheFederatedTokensEntityService) {
    super(dataEntityService, [
      DomainMethod.Create,
      DomainMethod.Delete,
      DomainMethod.Find,
      DomainMethod.FindOne
    ]);
  }
}
