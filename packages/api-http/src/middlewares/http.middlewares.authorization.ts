import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NestMiddleware,
  Optional
} from '@nestjs/common';

import {
  APIAuthorizationErrorType,
  APIAuthorizationService,
  Constants as NodeCAPICommonConstants
} from '@node-c/api-common';
import {
  AppConfigAPIHTTP,
  ConfigProviderService,
  HttpMethod,
  LoggerService,
  getRequestSignatureContent,
  isGenericObject
} from '@node-c/core';
import {
  IAMAuthenticationManagerUserTokenEnityFields,
  IAMAuthorizationService,
  IAMTokenManagerService
} from '@node-c/domain-iam';

import { NextFunction, Response } from 'express';

import { Constants } from '../common/definitions/common.constants.js';
import { RequestWithLocals } from '../common/definitions/common.definitions.js';
import { ErrorCodes } from '../common/definitions/common.errors.js';
import { checkRoutes } from '../common/utils/checkRoutes/checkRoutes.method.js';

/**
 * Authorization middleware - used for general authorization of the HTTP resource.
 */
@Injectable()
export class HTTPAuthorizationMiddleware implements NestMiddleware {
  @Inject(APIAuthorizationService)
  protected apiAuthorizationService: APIAuthorizationService;
  protected readonly authorizationErrorCodes: Record<
    APIAuthorizationErrorType,
    ErrorCodes
  > = {
    [APIAuthorizationErrorType.AuthInvalid]: ErrorCodes.AUTH_INVALID,
    [APIAuthorizationErrorType.AuthMissing]: ErrorCodes.AUTH_MISSING
  };
  @Optional()
  @Inject(NodeCAPICommonConstants.API_MODULE_AUTHORIZATION_SERVICE)
  protected authorizationService?: IAMAuthorizationService;
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(LoggerService)
  protected logger: LoggerService;
  @Inject(Constants.API_MODULE_NAME)
  protected moduleName: string;
  protected readonly regExps: { apiKey: RegExp } = { apiKey: /^ApiKey\s/ };
  @Optional()
  @Inject(Constants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE)
  protected tokenManager?: IAMTokenManagerService<IAMAuthenticationManagerUserTokenEnityFields>;

  protected get moduleConfig(): AppConfigAPIHTTP {
    return this.configProvider.config.api![this.moduleName] as AppConfigAPIHTTP;
  }

  protected async authorize(
    req: RequestWithLocals<unknown>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const { logger, tokenManager } = this;
    const { anonymousAccessRoutes } = this.moduleConfig;
    const requestMethod = req.method.toLowerCase();
    const originalUrl = req.originalUrl.split('?')[0];
    if (!req.locals) {
      req.locals = {};
    }
    if (
      anonymousAccessRoutes &&
      this.matchesRoute(anonymousAccessRoutes, originalUrl, requestMethod)
    ) {
      req.locals.isAnonymous = true;
      next();
      return;
    }
    if (req.headers.authorization?.match(this.regExps.apiKey)) {
      await this.authorizeApiKey({ originalUrl, req, requestMethod });
      req.locals.isApiKeyRoute = true;
      next();
      return;
    }
    if (!tokenManager) {
      logger.error(
        'Missing api key in the configuration and no tokenManager set up.'
      );
      throw new HttpException(
        {
          message: ErrorCodes.AUTH_MISSING,
          statusCode: HttpStatus.UNAUTHORIZED
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    const { authToken, refreshToken, useCookie } = this.getBearerTokens(req);
    const { error, newTokens, user, userId } =
      await this.apiAuthorizationService.authorizeTokens({
        accessToken: authToken,
        refreshToken
      });
    if (error) {
      throw new HttpException(
        {
          message: this.authorizationErrorCodes[error],
          statusCode: HttpStatus.UNAUTHORIZED
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
      newTokens;
    if (newAccessToken) {
      const refreshTokenValue = newRefreshToken || refreshToken;
      res.setHeader(
        'Authorization',
        `Bearer ${newAccessToken}${refreshTokenValue ? ` ${refreshTokenValue}` : ''}`
      );
      if (useCookie) {
        res.cookie(NodeCAPICommonConstants.SESSION_COOKIE_NAME, newAccessToken);
      }
    }
    if (user) {
      req.locals.user = user;
    }
    req.locals.userId = userId;
    next();
  }

  protected async authorizeApiKey(data: {
    originalUrl: string;
    req: RequestWithLocals<unknown>;
    requestMethod: string;
  }): Promise<void> {
    const { authorizationService, logger, moduleConfig } = this;
    const { originalUrl, req, requestMethod } = data;
    if (!authorizationService) {
      logger.error('No authorizationService set up for a non-anonymous route.');
      throw new HttpException(
        {
          message: ErrorCodes.AUTH_MISSING,
          statusCode: HttpStatus.UNAUTHORIZED
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    const { allowedApiKeyRoutes } = moduleConfig;
    const [apiKeyFromHeader, requestSignature] =
      req.headers.authorization?.replace(this.regExps.apiKey, '').split(' ') ||
      [];
    const { valid } = await authorizationService.authorizeApiKey(
      {
        apiKey: apiKeyFromHeader,
        signature: requestSignature,
        signatureContent: getRequestSignatureContent({
          body: req.body,
          fallback: originalUrl,
          method: requestMethod,
          query: req.query
        })
      },
      { config: moduleConfig }
    );
    if (!valid) {
      throw new HttpException(
        {
          message: ErrorCodes.AUTH_INVALID,
          statusCode: HttpStatus.FORBIDDEN
        },
        HttpStatus.FORBIDDEN
      );
    }
    // an empty allowedApiKeyRoutes means that all routes are allowed
    if (
      allowedApiKeyRoutes &&
      Object.keys(allowedApiKeyRoutes).length > 0 &&
      !this.matchesRoute(allowedApiKeyRoutes, originalUrl, requestMethod)
    ) {
      throw new HttpException(
        {
          message: ErrorCodes.ROUTE_NOT_ALLOWED,
          statusCode: HttpStatus.FORBIDDEN
        },
        HttpStatus.FORBIDDEN
      );
    }
  }

  protected getBearerTokens(req: RequestWithLocals<unknown>): {
    authToken?: string;
    refreshToken?: string;
    useCookie: boolean;
  } {
    const { authorization } = req.headers;
    if (
      typeof authorization === 'string' &&
      authorization.length > 0 &&
      authorization.match(NodeCAPICommonConstants.BEARER_AUTHORIZATION_PATTERN)
    ) {
      const tokens = authorization.split(' ');
      return {
        authToken: tokens[1],
        refreshToken: tokens[2],
        useCookie: false
      };
    }
    return {
      authToken: req.cookies[NodeCAPICommonConstants.SESSION_COOKIE_NAME],
      useCookie: true
    };
  }

  protected matchesRoute(
    routes: Record<string, HttpMethod[]>,
    url: string,
    method: string
  ): boolean {
    for (const route in routes) {
      if (!checkRoutes(url, [route])) {
        continue;
      }
      const routeMethods = routes[route];
      for (const routeMethod of routeMethods) {
        if (routeMethod === method) {
          return true;
        }
      }
    }
    return false;
  }

  async use(
    req: RequestWithLocals<unknown>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      await this.authorize(req, res, next);
    } catch (error) {
      this.logger.error(error);
      res
        .status(
          isGenericObject(error) && typeof error.status === 'number'
            ? error.status
            : HttpStatus.INTERNAL_SERVER_ERROR
        )
        .end();
    }
  }
}
