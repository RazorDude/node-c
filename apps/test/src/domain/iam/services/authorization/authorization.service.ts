import { Injectable } from '@nestjs/common';

import { IAMAuthorizationService } from '@node-c/domain-iam';

import { DomainIAMTokenManagerService } from '../tokenManager/tokenManager.service.js';

@Injectable()
export class DomainIAMAuthorizationService extends IAMAuthorizationService {
  constructor(tokenManager: DomainIAMTokenManagerService) {
    super(tokenManager);
  }
}
