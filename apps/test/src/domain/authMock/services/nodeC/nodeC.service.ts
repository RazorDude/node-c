import { Injectable } from '@nestjs/common';

import type { IAMAuthenticationRefreshExternalAccessTokenResult } from '@node-c/domain-iam';

// a mock of a Node-C provider app whose token renewal succeeds without returning the new tokens
@Injectable()
export class DomainAuthMockNodeCService {
  renewTokens(): IAMAuthenticationRefreshExternalAccessTokenResult {
    return {};
  }
}
