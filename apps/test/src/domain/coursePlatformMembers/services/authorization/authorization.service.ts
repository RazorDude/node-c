import { Injectable } from '@nestjs/common';

import { IAMAuthorizationService } from '@node-c/domain-iam';

import { DomainCoursePlatformMembersTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainCoursePlatformMembersAuthorizationService extends IAMAuthorizationService {
  constructor(tokenManager: DomainCoursePlatformMembersTokenManagerService) {
    super(tokenManager);
  }
}
