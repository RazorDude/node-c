import type { AppConfig, AppConfigDomainIAM } from '@node-c/core';

export interface AppConfigDomainAuthMock {
  accessTokenExpiresInSeconds: number;
  authorizationCodeLengthInBytes: number;
  refreshTokenLengthInBytes: number;
}

export type AppConfigTestApp = AppConfig & {
  domain: {
    authMock: AppConfigDomainAuthMock;
    iam: AppConfigDomainIAM;
  };
};

export interface PlaceholderCommonDefinition {
  property: string;
}
