import {
  IAMAuthenticationPassthroughConsumerRefreshExternalAccessTokenData,
  IAMAuthenticationPassthroughConsumerRefreshExternalAccessTokenResult
} from '@node-c/domain-iam';

import { DataCacheStandaloneUser } from '../../../../data/cacheStandalone/entities/users/users.entity.js';

export type CoursePlatformStandaloneAuthenticationPassthroughConsumerRefreshExternalAccessTokenData =
  IAMAuthenticationPassthroughConsumerRefreshExternalAccessTokenData;

export type CoursePlatformStandaloneAuthenticationPassthroughConsumerRefreshExternalAccessTokenResult =
  IAMAuthenticationPassthroughConsumerRefreshExternalAccessTokenResult;

export type CoursePlatformStandaloneAuthenticationPassthroughConsumerUserFields =
  DataCacheStandaloneUser;
