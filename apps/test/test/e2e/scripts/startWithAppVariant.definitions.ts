import { type DynamicModule } from '@nestjs/common';

import { type NodeCAppStartOptions } from '@node-c/core';
import { type TokenManagerCreateOptions } from '@node-c/domain-iam';

export enum AppVariant {
  APIAccessControlWithoutLocals = 'apiAccessControlWithoutLocals',
  APIAccessControlWithoutModuleName = 'apiAccessControlWithoutModuleName',
  APIAuthorizationLocalTokenWithoutIdentifierField = 'apiAuthorizationLocalTokenWithoutIdentifierField',
  APIAuthorizationServiceWithoutMethods = 'apiAuthorizationServiceWithoutMethods',
  APIAuthorizationTokenExistenceCheckWithoutIdentifierField = 'apiAuthorizationTokenExistenceCheckWithoutIdentifierField',
  APIAuthorizationWithoutAuthenticationManager = 'apiAuthorizationWithoutAuthenticationManager',
  APIAuthorizationWithoutTokenManager = 'apiAuthorizationWithoutTokenManager',
  APINoConfig = 'apiNoConfig',
  APINoListener = 'apiNoListener',
  APINoPort = 'apiNoPort',
  APIStringPort = 'apiStringPort',
  Standalone = 'standalone',
  TokenManagerExternalTokenAsLocalWithoutExternalToken = 'tokenManagerExternalTokenAsLocalWithoutExternalToken',
  TokenManagerPersistWithoutTokensService = 'tokenManagerPersistWithoutTokensService',
  TokenManagerWithoutSecret = 'tokenManagerWithoutSecret'
}

export interface StartWithAppVariantItem {
  appModule: DynamicModule;
  selfRequestHeaders?: Record<string, string>;
  selfRequestTokenOptions?: TokenManagerCreateOptions;
  startOptions?: NodeCAppStartOptions;
}
