import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NestMiddleware,
  Optional
} from '@nestjs/common';
import {
  AppConfigAPIHTTP,
  ConfigProviderService,
  HttpMethod,
  LoggerService,
  getRequestSignatureContent
} from '@node-c/core';
import {
  DecodedTokenContent,
  IAMAuthenticationManagerService,
  IAMAuthenticationManagerUserTokenEnityFields,
  IAMAuthorizationService,
  IAMTokenManagerService
} from '@node-c/domain-iam';

import { NextFunction, Response } from 'express';

import { Constants } from '../common/definitions/common.constants.js';
import { RequestWithLocals } from '../common/definitions/common.definitions.js';
import { ErrorCodes } from '../common/definitions/common.errors.js';
import { checkRoutes } from '../common/utils/utils.checkRoutes.js';

const regExps = {
  apiKey: new RegExp(/^ApiKey\s/),
  bearer: new RegExp(/^Bearer\s/)
};

/**
 * Authorization middleware - used for general authorization of the HTTP resource.
 */
@Injectable()
export class HTTPAuthorizationMiddleware<
  User extends object
> implements NestMiddleware {
  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    @Optional()
    @Inject(Constants.API_MODULE_AUTHORIZATION_SERVICE)
    protected authorizationService: IAMAuthorizationService | undefined,
    protected configProvider: ConfigProviderService,
    protected logger: LoggerService,
    @Inject(Constants.API_MODULE_NAME)
    protected moduleName: string,
    @Optional()
    @Inject(Constants.AUTHORIZATION_MIDDLEWARE_AUTHENTICATION_MANAGER_SERVICE)
    protected authenticationManager?: IAMAuthenticationManagerService<User>,
    @Optional()
    @Inject(Constants.AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE)
    protected tokenManager?: IAMTokenManagerService<IAMAuthenticationManagerUserTokenEnityFields>
  ) {}

  protected async authorize(
    req: RequestWithLocals<unknown>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const {
      authenticationManager,
      authorizationService,
      configProvider,
      logger,
      moduleName,
      tokenManager
    } = this;
    const moduleConfig = configProvider.config.api![
      moduleName
    ] as AppConfigAPIHTTP;
    const { anonymousAccessRoutes } = moduleConfig;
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
    if (req.headers.authorization?.match(regExps.apiKey)) {
      await this.authorizeApiKey({
        authorizationService,
        moduleConfig,
        originalUrl,
        req,
        requestMethod
      });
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
    const { newAccessToken, newRefreshToken, tokenContent, valid } =
      await authorizationService.authorizeBearer<IAMAuthenticationManagerUserTokenEnityFields>(
        { authToken, refreshToken },
        { identifierDataField: authenticationManager ? 'userId' : undefined }
      );
    if (!valid) {
      throw new HttpException(
        {
          message: ErrorCodes.AUTH_INVALID,
          statusCode: HttpStatus.UNAUTHORIZED
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    if (authenticationManager) {
      const user = await this.getUser(
        authenticationManager,
        tokenContent,
        moduleConfig
      );
      if (user) {
        req.locals.user = user;
      }
    }
    this.setRefreshedTokens(res, {
      newAccessToken,
      newRefreshToken,
      refreshToken,
      useCookie
    });
    next();
  }

  protected async authorizeApiKey(data: {
    authorizationService: IAMAuthorizationService;
    moduleConfig: AppConfigAPIHTTP;
    originalUrl: string;
    req: RequestWithLocals<unknown>;
    requestMethod: string;
  }): Promise<void> {
    const {
      authorizationService,
      moduleConfig,
      originalUrl,
      req,
      requestMethod
    } = data;
    const { allowedApiKeyRoutes } = moduleConfig;
    const [apiKeyFromHeader, requestSignature] =
      req.headers.authorization?.replace(regExps.apiKey, '').split(' ') || [];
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
      authorization.match(regExps.bearer)
    ) {
      const tokens = authorization.split(' ');
      return {
        authToken: tokens[1],
        refreshToken: tokens[2],
        useCookie: false
      };
    }
    return { authToken: req.cookies.sid, useCookie: true };
  }

  protected async getUser(
    authenticationManager: IAMAuthenticationManagerService<User>,
    tokenContent:
      | DecodedTokenContent<IAMAuthenticationManagerUserTokenEnityFields>
      | undefined,
    moduleConfig: AppConfigAPIHTTP
  ): Promise<unknown> {
    const { logger } = this;
    const userId = tokenContent?.data?.userId;
    if (!userId) {
      logger.error('Missing userId in the tokenContent data.');
      throw new HttpException(
        {
          message: ErrorCodes.AUTH_INVALID,
          statusCode: HttpStatus.UNAUTHORIZED
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    // use the bearer access/id token decoded payload for the user data, if configured this way
    const userFromToken = tokenContent.data?.user;
    if (userFromToken) {
      return userFromToken;
    }
    if (!moduleConfig.localSearchForUsersEnabledOnAuthorization) {
      return undefined;
    }
    const user =
      await authenticationManager.domainUsersEntityService?.getUserWithPermissionsData(
        {
          filters: { id: userId }
        }
      );
    if (!user) {
      logger.error('Missing user data in the session.');
      throw new HttpException(
        {
          message: ErrorCodes.AUTH_INVALID,
          statusCode: HttpStatus.UNAUTHORIZED
        },
        HttpStatus.UNAUTHORIZED
      );
    }
    return user;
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

  protected setRefreshedTokens(
    res: Response,
    data: {
      newAccessToken?: string;
      newRefreshToken?: string;
      refreshToken?: string;
      useCookie: boolean;
    }
  ): void {
    const { newAccessToken, newRefreshToken, refreshToken, useCookie } = data;
    if (!newAccessToken) {
      return;
    }
    const refreshTokenValue = newRefreshToken || refreshToken;
    res.setHeader(
      'Authorization',
      `Bearer ${newAccessToken}${refreshTokenValue ? ` ${refreshTokenValue}` : ''}`
    );
    if (useCookie) {
      res.cookie('sid', newAccessToken);
    }
  }

  use(
    req: RequestWithLocals<unknown>,
    res: Response,
    next: NextFunction
  ): void {
    this.authorize(req, res, next).then(
      () => true,
      (err) => {
        this.logger.error(err);
        res.status(err?.status || HttpStatus.INTERNAL_SERVER_ERROR).end();
      }
    );
  }
}
