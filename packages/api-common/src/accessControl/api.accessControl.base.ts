import { ExecutionContext, Inject } from '@nestjs/common';
import { ModuleRef, Reflector } from '@nestjs/core';

import { LoggerService, Constants as NodeCCoreConstants } from '@node-c/core';
import { Constants as NodeCDomainIAMConstants } from '@node-c/domain-iam';

import {
  AccessControlContext,
  AccessControlResource
} from './api.accessControl.decorators.js';
import { AccessControlContextValue } from './api.accessControl.definitions.js';

export abstract class APIAccessControlBase {
  @Inject(LoggerService)
  protected logger: LoggerService;

  constructor(
    protected moduleRef: ModuleRef,
    protected reflector: Reflector
  ) {}

  // Moved to a separate method to reducle cognitive complexity.
  protected getModuleName(): string | undefined {
    const { moduleRef } = this;
    let accessControlModuleName: string | undefined;
    try {
      accessControlModuleName = moduleRef.get(
        NodeCDomainIAMConstants.ACCESS_CONTROL_MODULE_NAME
      );
    } catch {
      // moduleRef.get throws when the API module doesn't provide its own access control module name
    }
    return (
      accessControlModuleName ||
      moduleRef.get(NodeCCoreConstants.API_MODULE_NAME)
    );
  }

  // Moved to a separate method to reducle cognitive complexity.
  protected getResourceData(context: ExecutionContext): {
    resource: string;
    resourceContext: string;
  } {
    const { reflector } = this;
    const contextClass = context.getClass();
    const contextHandler = context.getHandler();
    const resource = reflector.get(AccessControlResource, contextHandler);
    // undefined when the controller has no AccessControlContext decorator
    const resourceContextData = reflector.get<
      AccessControlContextValue | undefined
    >(AccessControlContext.KEY, contextClass);
    if (typeof resourceContextData === 'string') {
      return {
        resource: resource || contextHandler.name,
        resourceContext: resourceContextData || contextClass.name
      };
    }
    return {
      resource:
        resource ||
        resourceContextData?.resourceMap[contextHandler.name] ||
        contextHandler.name,
      resourceContext: resourceContextData?.context || contextClass.name
    };
  }
}
