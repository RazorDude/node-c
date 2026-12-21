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

import { APIAccessControlBase } from '@node-c/api-common';
import { setNested } from '@node-c/core';
import {
  IAMAuthorizationService,
  IAMUserWithPermissionsData
} from '@node-c/domain-iam';

import { Observable, map } from 'rxjs';

import { RequestWithLocals } from '../common/definitions/common.definitions.js';

/**
 * Access control interceptor - used for both role-based and fine-grained access control.
 */
@Injectable()
export class HTTPAccessControlInterceptor<
  User extends IAMUserWithPermissionsData<unknown, unknown>
>
  extends APIAccessControlBase
  implements NestInterceptor
{
  constructor(moduleRef: ModuleRef, reflector: Reflector) {
    super(moduleRef, reflector);
  }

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
    const { logger } = this;
    const contextClass = context.getClass();
    const contextHandler = context.getHandler();
    const moduleName = this.getModuleName();
    if (!moduleName) {
      logger.error(
        `[HTTPAccessControlInterceptor]: No moduleName configured for ${contextClass.name}.${contextHandler.name}.`
      );
      throw new HttpException(
        'Internal Server Error',
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
    const accessControlOptions = {
      moduleName,
      ...this.getResourceData(context)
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
      accessControlOptions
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
    return next
      .handle()
      .pipe(
        map((data?: unknown) =>
          IAMAuthorizationService.filterOutputData(usedPermissions, data)
        )
      );
  }
}
