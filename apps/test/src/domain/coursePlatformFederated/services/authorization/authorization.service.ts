import { Injectable } from '@nestjs/common';

import { IAMAuthorizationService } from '@node-c/domain-iam';

import { DomainCoursePlatformFederatedTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainCoursePlatformFederatedAuthorizationService extends IAMAuthorizationService {
  constructor(tokenManager: DomainCoursePlatformFederatedTokenManagerService) {
    super(tokenManager);
  }
}
