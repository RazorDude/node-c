import { Injectable } from '@nestjs/common';

import { IAMAuthorizationService } from '@node-c/domain-iam';

import { DomainCoursePlatformStandaloneTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainCoursePlatformStandaloneAuthorizationService extends IAMAuthorizationService {
  constructor(tokenManager: DomainCoursePlatformStandaloneTokenManagerService) {
    super(tokenManager);
  }
}
