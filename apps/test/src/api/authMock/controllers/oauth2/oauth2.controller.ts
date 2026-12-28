import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Injectable,
  Post,
  Query,
  Res,
  UseInterceptors,
  UsePipes
} from '@nestjs/common';

import { UpdatableValidationPipe } from '@node-c/api-common';
import { HTTPErrorInterceptor } from '@node-c/api-http';

import type { Response } from 'express';

import type { DomainAuthMockOAuth2TokenResult } from '../../../../domain/authMock/services/oauth2/oauth2.definitions.js';
import { DomainAuthMockOAuth2Service } from '../../../../domain/authMock/services/oauth2/oauth2.service.js';

import { APIAuthMockOAuth2AuthorizeDto } from './dto/authorize.dto.js';
import { APIAuthMockOAuth2TokenDto } from './dto/token.dto.js';

// the same paths as Okta's org authorization server
@Injectable()
@Controller('oauth2')
@UseInterceptors(HTTPErrorInterceptor)
@UsePipes(UpdatableValidationPipe)
export class APIAuthMockOAuth2Controller {
  constructor(protected domainOAuth2Service: DomainAuthMockOAuth2Service) {}

  @Get('authorize')
  async authorize(
    @Query() query: APIAuthMockOAuth2AuthorizeDto,
    @Res() res: Response
  ): Promise<void> {
    const redirectUrl = await this.domainOAuth2Service.authorize({
      clientId: query.client_id,
      codeChallenge: query.code_challenge,
      codeChallengeMethod: query.code_challenge_method,
      loginHint: query.login_hint,
      nonce: query.nonce,
      redirectUri: query.redirect_uri,
      responseType: query.response_type,
      scope: query.scope,
      state: query.state
    });
    res.redirect(HttpStatus.FOUND, redirectUrl);
  }

  @HttpCode(HttpStatus.OK)
  @Post('token')
  exchangeToken(
    @Body() body: APIAuthMockOAuth2TokenDto
  ): Promise<DomainAuthMockOAuth2TokenResult> {
    return this.domainOAuth2Service.exchangeToken({
      clientId: body.client_id,
      clientSecret: body.client_secret,
      code: body.code,
      codeVerifier: body.code_verifier,
      grantType: body.grant_type,
      redirectUri: body.redirect_uri,
      refreshToken: body.refresh_token
    });
  }

  @Get('userinfo')
  getUserInfo(
    @Headers('authorization') authorization: string | undefined,
    @Res() res: Response
  ): void {
    const userInfo = this.domainOAuth2Service.getUserInfo({
      accessToken: authorization?.split(' ')[1]
    });
    if (!userInfo) {
      // end sets no content type, the same as a proxy whose upstream is down
      res
        .status(HttpStatus.SERVICE_UNAVAILABLE)
        .end('The userinfo endpoint is unavailable.');
      return;
    }
    res.json(userInfo);
  }
}
