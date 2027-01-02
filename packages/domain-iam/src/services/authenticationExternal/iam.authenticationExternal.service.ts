import {
  IAMAuthenticationRefreshExternalAccessTokenData,
  IAMAuthenticationRefreshExternalAccessTokenResult,
  IAMAuthenticationVerifyExternalAccessTokenData,
  IAMAuthenticationVerifyExternalAccessTokenResult
} from '../authentication/iam.authentication.definitions.js';
import { IAMAuthenticationService } from '../authentication/iam.authentication.service.js';

export abstract class IAMExternalAuthenticationService<
  CompleteContext extends object,
  InitiateContext extends object
> extends IAMAuthenticationService<CompleteContext, InitiateContext> {
  constructor(serviceName: string) {
    super(serviceName);
    this.isLocal = false;
  }

  abstract refreshExternalAccessToken(
    data: IAMAuthenticationRefreshExternalAccessTokenData
  ): Promise<IAMAuthenticationRefreshExternalAccessTokenResult>;

  abstract verifyExternalAccessToken(
    data: IAMAuthenticationVerifyExternalAccessTokenData
  ): Promise<IAMAuthenticationVerifyExternalAccessTokenResult>;
}
