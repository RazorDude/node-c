import {
  Controller,
  Injectable,
  Post,
  Put,
  UseInterceptors
} from '@nestjs/common';

import { HTTPErrorInterceptor } from '@node-c/api-http';
import type { IAMAuthenticationRefreshExternalAccessTokenResult } from '@node-c/domain-iam';

import { DomainAuthMockNodeCService } from '../../../../domain/authMock/services/nodeC/nodeC.service.js';

@Injectable()
@Controller('nodeC')
@UseInterceptors(HTTPErrorInterceptor)
export class APIAuthMockNodeCController {
  constructor(protected domainNodeCService: DomainAuthMockNodeCService) {}

  @Post('users/auth')
  authenticate(): {
    accessToken: string;
    idToken: string;
    refreshToken: string;
  } {
    return this.domainNodeCService.authenticate();
  }

  @Put('users/tokens')
  renewTokens(): IAMAuthenticationRefreshExternalAccessTokenResult {
    return this.domainNodeCService.renewTokens();
  }
}
