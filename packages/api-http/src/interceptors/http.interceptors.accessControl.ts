/* oxlint-disable eslint/require-await -- Enforced by parent class definitions */
import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor
} from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';

import {
  GenericObject,
  LoggerService,
  Constants as NodeCCoreConstants,
  setNested
} from '@node-c/core';
import {
  IAMAuthorizationService,
  IAMUserWithPermissionsData,
  Constants as NodeCDomainIAMConstants
} from '@node-c/domain-iam';

import { Observable, map } from 'rxjs';

import { RequestWithLocals } from '../common/definitions/common.definitions.js';
import { AccessControlContextValue } from '../decorators/http.decorators.accessControl.definitions.js';
import {
  AccessControlContext,
  AccessControlResource
} from '../decorators/http.decorators.accessControl.js';

/**
 * Access control interceptor - used for both role-based and fine-grained access control.
 */
@Injectable()
export class HTTPAccessControlInterceptor<
  User extends IAMUserWithPermissionsData<unknown, unknown>
> implements NestInterceptor {
  constructor(
    protected logger: LoggerService,
    protected moduleRef: ModuleRef,
    protected reflector: Reflector
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler
  ): Promise<Observable<unknown>> {
    const [req]: [RequestWithLocals<User>, unknown] = context.getArgs();
    const locals = req.locals;
    if (!locals) {
      throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    }
    if (locals.isAnonymous || locals.isApiKeyRoute) {
      return next.handle();
    }
    const { logger, moduleRef, reflector } = this;
    const contextClass = context.getClass();
    const contextHandler = context.getHandler();
    let accessControlModuleName: string | undefined;
    try {
      accessControlModuleName = moduleRef.get(
        NodeCDomainIAMConstants.ACCESS_CONTROL_MODULE_NAME
      );
    } catch {
      // moduleRef.get throws when the API module doesn't provide its own access control module name
    }
    const moduleName =
      accessControlModuleName ||
      moduleRef.get(NodeCCoreConstants.API_MODULE_NAME);
    if (!moduleName) {
      logger.error(
        `[HTTPAccessControlInterceptor]: No moduleName configured for ${contextClass.name}.${contextHandler.name}.`
      );
      throw new HttpException(
        'Internal Server Error',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
    // undefined when the controller has no AccessControlContext decorator
    const resourceContextData = reflector.get<
      AccessControlContextValue | undefined
    >(AccessControlContext.KEY, contextClass);
    const accessControlOptions = {
      moduleName,
      resource:
        reflector.get(AccessControlResource, contextHandler) ||
        (typeof resourceContextData !== 'string' &&
          resourceContextData?.resourceMap[contextHandler.name]) ||
        contextHandler.name,
      resourceContext:
        (typeof resourceContextData === 'string' && resourceContextData) ||
        (typeof resourceContextData !== 'string' &&
          resourceContextData?.context) ||
        contextClass.name
    };
    const { user } = locals;
    if (!user) {
      logger.error(
        `[${moduleName}][HTTPAccessControlInterceptor]: No user data for ${contextClass.name}.${contextHandler.name}.`
      );
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }
    const {
      errorCode,
      hasAccess,
      inputDataToBeMutated,
      permissions: usedPermissions
    } = IAMAuthorizationService.checkAccess(
      {
        body: req.body,
        headers: req.headers,
        params: req.params,
        query: req.query
      },
      user,
      { ...accessControlOptions, logger }
    );
    if (!hasAccess) {
      logger.error(
        `[${moduleName}][HTTPAccessControlInterceptor]: No user access to resource ${accessControlOptions.moduleName}.${accessControlOptions.resourceContext}.${accessControlOptions.resource} - ${errorCode}.`
      );
      throw new HttpException('Forbidden', HttpStatus.FORBIDDEN);
    }
    for (const key in inputDataToBeMutated) {
      setNested(req, key, inputDataToBeMutated[key], {
        removeNestedFieldEscapeSign: true
      });
    }
    return next.handle().pipe(
      map((data?: unknown) => {
        if (
          typeof data === 'undefined' ||
          data === null ||
          typeof data !== 'object' ||
          data instanceof Date
        ) {
          return data;
        }
        const actualData = data as GenericObject;
        const { outputDataToBeMutated } =
          IAMAuthorizationService.processOutputData(
            usedPermissions,
            actualData
          );
        for (const key in outputDataToBeMutated) {
          setNested(actualData, key, outputDataToBeMutated[key]);
        }
        return actualData;
      })
    );
  }
}
