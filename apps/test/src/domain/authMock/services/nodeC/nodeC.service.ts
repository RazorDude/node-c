import * as crypto from 'node:crypto';

import { Injectable } from '@nestjs/common';

import { type GenericObject, base64UrlEncode } from '@node-c/core';
import type { IAMAuthenticationRefreshExternalAccessTokenResult } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';

@Injectable()
export class DomainAuthMockNodeCService {
  protected static readonly SIGNING_SECRET = 'nodeCMockSecret';
  protected static readonly TOKEN_EXPIRY_SECONDS = 3600;
  protected static readonly USER_ID = 1;

  authenticate(): {
    accessToken: string;
    idToken: string;
    refreshToken: string;
  } {
    const now = Math.floor(Date.now() / Constants.MILLISECONDS_IN_A_SECOND);
    const exp = now + DomainAuthMockNodeCService.TOKEN_EXPIRY_SECONDS;
    const tokenPayload = {
      data: { userId: DomainAuthMockNodeCService.USER_ID },
      exp,
      iat: now
    };
    return {
      accessToken: this.signToken(tokenPayload),
      idToken: this.signToken(tokenPayload),
      refreshToken: this.signToken(tokenPayload)
    };
  }

  renewTokens(): IAMAuthenticationRefreshExternalAccessTokenResult {
    return {};
  }

  protected signToken(payload: GenericObject): string {
    const header = base64UrlEncode(
      JSON.stringify({ alg: 'HS256', typ: 'JWT' })
    );
    const body = base64UrlEncode(JSON.stringify(payload));
    const content = `${header}.${body}`;
    const signature = crypto
      .createHmac('sha256', DomainAuthMockNodeCService.SIGNING_SECRET)
      .update(content)
      .digest('base64url');
    return `${content}.${signature}`;
  }
}
