import type {
  AppConfig,
  AppConfigDataRDB,
  AppConfigDomainIAM
} from '@node-c/core';

export type AppConfigDataDB = AppConfigDataRDB & {
  passwordHashing: { algorithm: string; secret: string };
};

export interface AppConfigDomainAuthMock {
  accessTokenExpiresInSeconds: number;
  authorizationCodeLengthInBytes: number;
  refreshTokenLengthInBytes: number;
}

export type AppConfigTestApp = AppConfig & {
  data: {
    db: AppConfigDataDB;
  };
  domain: {
    authMock: AppConfigDomainAuthMock;
    iam: AppConfigDomainIAM;
  };
};

export enum UserIdentifierField {
  Email = 'email'
}
