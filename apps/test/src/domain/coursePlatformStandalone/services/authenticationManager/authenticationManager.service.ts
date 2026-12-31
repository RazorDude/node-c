import { Injectable } from '@nestjs/common';

import { AppConfigDomainIAMAuthenticationStep } from '@node-c/core';
import {
  IAMAuthenticationManagerAuthenticateCompleteReturnData,
  IAMAuthenticationManagerAuthenticateOptions,
  IAMAuthenticationManagerAuthenticateReturnData,
  IAMAuthenticationManagerService,
  IAMAuthenticationPassthroughCompleteData
} from '@node-c/domain-iam';

import ld from 'lodash';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { UserIdentifierField } from '../../../../common/definitions/common.definitions.js';
import { DataCacheAuthUserStepDataItemsEntityService } from '../../../../data/cacheAuth/entities/userStepDataItems/userStepDataItems.service.js';
import { DataDBUsersDataEntityServiceData } from '../../../../data/db/entities/users/users.definitions.js';
import { DataDBUser } from '../../../../data/db/entities/users/users.entity.js';

import { DomainCoursePlatformStandaloneAuthenticationOktaService } from '../authenticationOkta/authenticationOkta.service.js';
import { CoursePlatformStandaloneAuthenticationPassthroughConsumerService } from '../authenticationPassthroughConsumer/authenticationPassthroughConsumer.service.js';
import { DomainCoursePlatformStandaloneAuthenticationUserLocalService } from '../authenticationUserLocal/authenticationUserLocal.service.js';
import { DomainCoursePlatformStandaloneTokenManagerService } from '../tokenManager/tokenManager.service.js';
import { DomainCoursePlatformStandaloneUsersServiceData } from '../users/users.definitions.js';
import { DomainCoursePlatformStandaloneUsersService } from '../users/users.service.js';

@Injectable()
export class DomainCoursePlatformStandaloneAuthenticationManagerService extends IAMAuthenticationManagerService<
  DataDBUser,
  DomainCoursePlatformStandaloneUsersServiceData<DataDBUser>,
  DataDBUsersDataEntityServiceData<DataDBUser>
> {
  // oxlint-disable-next-line eslint/max-params -- DI.
  constructor(
    protected authenticationOktaService: DomainCoursePlatformStandaloneAuthenticationOktaService,
    protected authenticationPassthroughConsumerService: CoursePlatformStandaloneAuthenticationPassthroughConsumerService,
    protected authenticationUserLocalService: DomainCoursePlatformStandaloneAuthenticationUserLocalService,
    protected dataUserStepDataItemsService: DataCacheAuthUserStepDataItemsEntityService,
    domainUsersEntityService: DomainCoursePlatformStandaloneUsersService,
    tokenManager: DomainCoursePlatformStandaloneTokenManagerService
  ) {
    super(
      {
        [Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_OKTA_SERVICE_NAME]:
          authenticationOktaService,
        [Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_PASSTHROUGH_SERVICE_NAME]:
          authenticationPassthroughConsumerService,
        [Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_USER_LOCAL_SERVICE_NAME]:
          authenticationUserLocalService
      },
      dataUserStepDataItemsService,
      domainUsersEntityService,
      tokenManager
    );
  }

  authenticate<AuthData = IAMAuthenticationPassthroughCompleteData>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData> & {
      step: AppConfigDomainIAMAuthenticationStep.Complete;
    }
  ): Promise<
    IAMAuthenticationManagerAuthenticateCompleteReturnData<DataDBUser>
  >;
  authenticate<AuthData = IAMAuthenticationPassthroughCompleteData>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData>
  ): Promise<IAMAuthenticationManagerAuthenticateReturnData<DataDBUser>>;
  async authenticate<AuthData = IAMAuthenticationPassthroughCompleteData>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData>
  ): Promise<IAMAuthenticationManagerAuthenticateReturnData<DataDBUser>> {
    const authenticateResult = await super.authenticate(options);
    if (
      'nextStepsRequired' in authenticateResult ||
      (options.step !== AppConfigDomainIAMAuthenticationStep.Complete &&
        options.auth.type ===
          Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_OKTA_SERVICE_NAME) ||
      options.auth.type ===
        Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_PASSTHROUGH_SERVICE_NAME
    ) {
      return authenticateResult;
    }
    // Here, the local tokens are intentionally set as "external", so that they're used as such by the
    // passthrough provider. It'll then decode them and find the user based on the idToken data.
    const passthroughResult = await this.authenticate({
      auth: {
        externalAccessToken: authenticateResult.accessToken,
        externalIdToken: authenticateResult.idToken,
        externalRefreshToken: authenticateResult.refreshToken,
        type: Constants.DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_PASSTHROUGH_SERVICE_NAME
      },
      filters: { email: authenticateResult.user.email },
      mainFilterField: UserIdentifierField.Email,
      step: AppConfigDomainIAMAuthenticationStep.Complete
    });
    return {
      ...ld.omit(authenticateResult, [
        'accessToken',
        'idToken',
        'refreshToken',
        'user'
      ]),
      ...passthroughResult,
      user: ld.merge(authenticateResult.user, passthroughResult.user)
    };
  }
}
