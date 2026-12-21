import { DataCacheStandaloneUser } from '../../../../data/cacheStandalone/entities/users/users.entity.js';

export type DomainCoursePlatformStandaloneAuthenticationUserLocalUserFields =
  DataCacheStandaloneUser & {
    password: string;
  };
