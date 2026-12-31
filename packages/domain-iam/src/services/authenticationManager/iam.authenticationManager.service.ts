import { Inject } from '@nestjs/common';

import {
  AppConfigCommonDomainIAMAuthServiceConfigCompleteSettings,
  AppConfigCommonDomainIAMAuthServiceConfigInitiateSettings,
  AppConfigDomainIAM,
  AppConfigDomainIAMAuthenticationStep,
  ApplicationError,
  ConfigProviderService,
  Constants as CoreConstants,
  DataDefaultData,
  DataEntityService,
  DataSaveOnConflict,
  DomainEntityServiceDefaultData,
  GenericObject,
  LoggerService,
  getNested,
  setNested
} from '@node-c/core';

import ld from 'lodash';

import { Constants } from '../../common/definitions/common.constants.js';
import {
  IAMAuthenticationCompleteData,
  IAMAuthenticationCompleteOptions,
  IAMAuthenticationGetUserDataFromExternalTokenPayloadsData,
  IAMAuthenticationType
} from '../authentication/iam.authentication.definitions.js';
import { IAMAuthenticationService } from '../authentication/iam.authentication.service.js';
import { IAMAuthenticationOAuth2CompleteResult } from '../authenticationOAuth2/iam.authenticationOAuth2.definitions.js';
import { IAMAuthenticationOAuth2Service } from '../authenticationOAuth2/iam.authenticationOAuth2.service.js';
import { IAMAuthenticationUserLocalCompleteResult } from '../authenticationUserLocal/iam.authenticationUserLocal.definitions.js';
import { IAMAuthenticationUserLocalService } from '../authenticationUserLocal/iam.authenticationUserLocal.service.js';
import {
  DecodedTokenContent,
  TokenType
} from '../tokenManager/iam.tokenManager.definitions.js';
import { IAMTokenManagerService } from '../tokenManager/iam.tokenManager.service.js';
import { IAMUserWithPermissionsData } from '../users/iam.users.definitions.js';
import { IAMUsersService } from '../users/iam.users.service.js';

import {
  IAMAuthenticationManagerAuthenticateCompleteReturnData,
  IAMAuthenticationManagerAuthenticateOptions,
  IAMAuthenticationManagerAuthenticateReturnData,
  IAMAuthenticationManagerExecuteStepData,
  IAMAuthenticationManagerExecuteStepOptions,
  IAMAuthenticationManagerExecuteStepResult,
  IAMAuthenticationManagerGetAuthorizedUserErrorCode,
  IAMAuthenticationManagerGetAuthorizedUserOptions,
  IAMAuthenticationManagerGetAuthorizedUserResult,
  IAMAuthenticationManagerRenewTokensData,
  IAMAuthenticationManagerRenewTokensResult,
  IAMAuthenticationManagerStepUserData,
  IAMAuthenticationManagerUserTokenEnityFields,
  IAMAuthenticationManagerUserTokenUserIdentifier
} from './iam.authenticationManager.definitions.js';

type AuthenticationStepResult =
  | IAMAuthenticationOAuth2CompleteResult
  | IAMAuthenticationUserLocalCompleteResult;

type AuthenticationStepSettings =
  | AppConfigCommonDomainIAMAuthServiceConfigCompleteSettings
  | AppConfigCommonDomainIAMAuthServiceConfigInitiateSettings;

export class IAMAuthenticationManagerService<
  User extends object = object,
  Data extends DomainEntityServiceDefaultData<Partial<User>> =
    DomainEntityServiceDefaultData<Partial<User>>,
  DataEntityServiceData extends DataDefaultData<Partial<User>> =
    DataDefaultData<Partial<User>>
> {
  @Inject(ConfigProviderService)
  protected configProvider: ConfigProviderService;
  @Inject(LoggerService)
  protected logger: LoggerService;
  @Inject(CoreConstants.DOMAIN_MODULE_NAME)
  protected moduleName: string;

  constructor(
    protected authServices: {
      [IAMAuthenticationType.OAuth2]?: IAMAuthenticationOAuth2Service<
        object,
        object
      >;
      [IAMAuthenticationType.UserLocal]?: IAMAuthenticationUserLocalService<
        object,
        object
      >;
    } & {
      [serviceName: string]:
        | IAMAuthenticationService<object, object>
        | undefined;
    },
    protected dataUsersAuthCacheService?: DataEntityService<GenericObject>,
    public domainUsersEntityService?: IAMUsersService<
      User,
      DataEntityService<User, DataEntityServiceData>,
      Data,
      | Record<
          string,
          DataEntityService<Partial<User>, DataDefaultData<object>>
        >
      | undefined
    >,
    protected tokenManager?: IAMTokenManagerService<IAMAuthenticationManagerUserTokenEnityFields>
  ) {}

  protected assertValidStepResult(
    stepResult: IAMAuthenticationManagerExecuteStepResult<User>['stepResult'],
    logPrefix: string
  ): void {
    if (
      !(
        stepResult.valid ||
        (stepResult as unknown as { nextStepsRequired: boolean })
          .nextStepsRequired
      ) ||
      (stepResult.mfaUsed && !stepResult.mfaValid)
    ) {
      this.logger.info(`${logPrefix}[Part 4]: Bad step result:`, stepResult);
      throw new ApplicationError('Authentication failed.');
    }
  }

  authenticate<AuthData = unknown>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData> & {
      step: AppConfigDomainIAMAuthenticationStep.Complete;
    }
  ): Promise<IAMAuthenticationManagerAuthenticateCompleteReturnData<User>>;
  authenticate<AuthData = unknown>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData>
  ): Promise<IAMAuthenticationManagerAuthenticateReturnData<User>>;
  async authenticate<AuthData = unknown>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData>
  ): Promise<IAMAuthenticationManagerAuthenticateReturnData<User>> {
    const { logger, moduleName } = this;
    const {
      auth: { type: authType },
      rememberUser
    } = options;
    logger.info(
      `[Domain.${moduleName}.AuthenticationManager][${authType}]: Login attempt started${options.step ? ` for step ${options.step}` : ''}.`
    );
    const {
      issueTokens,
      step,
      stepConfig,
      stepResult,
      user,
      userFilterField,
      userFilterValue
    } = await this.runAuthenticationSteps(options);
    // 5. Process the external access, refresh and, optionally, id tokens that are returned by the step execution.
    const actualStepResult = stepResult as AuthenticationStepResult;
    const { externalAccessToken, externalRefreshToken } =
      this.getExternalTokens({
        authType,
        stepConfig,
        stepResult: actualStepResult,
        userFilterField,
        userFilterValue
      });
    // 6. Token management. In this case, we will definitely have the user, or will be forced to create it.
    if (issueTokens) {
      const tokensData = await this.issueLocalTokens({
        authType,
        externalAccessToken,
        externalRefreshToken,
        rememberUser,
        step,
        stepConfig,
        stepResult: actualStepResult,
        user,
        userFilterField,
        userFilterValue
      });
      return this.getPublicStepResultFields(stepConfig, stepResult, tokensData);
    }
    return this.getPublicStepResultFields(stepConfig, stepResult, {
      nextStepsRequired: true
    });
  }

  protected buildStepInputOptions(data: {
    initiateStepResult?: IAMAuthenticationManagerExecuteStepOptions['initiateStepResult'];
    mainFilterField: string;
    user: IAMUserWithPermissionsData<User, unknown> | null;
    userFilters?: GenericObject;
  }): GenericObject | undefined {
    const { configProvider, moduleName } = this;
    const { defaultUserIdentifierField } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { initiateStepResult, mainFilterField, user, userFilters } = data;
    let stepInputOptions: GenericObject | undefined;
    if (user) {
      stepInputOptions = {
        context: user,
        contextIdentifierField: defaultUserIdentifierField
      };
    } else if (userFilters) {
      stepInputOptions = {
        context: userFilters,
        contextIdentifierField: mainFilterField
      };
    }
    if (!initiateStepResult) {
      return stepInputOptions;
    }
    return {
      ...stepInputOptions,
      initiateStepResult
    };
  }

  protected async decodeStepResultTokens(data: {
    authType: string;
    stepConfig: AuthenticationStepSettings;
    stepResult: IAMAuthenticationManagerExecuteStepResult<User>['stepResult'];
  }): Promise<IAMAuthenticationManagerExecuteStepResult<User>['stepResult']> {
    const { authType, stepConfig, stepResult } = data;
    if (
      !('decodeReturnedTokens' in stepConfig) ||
      !stepConfig.decodeReturnedTokens
    ) {
      return stepResult;
    }
    const tokensForDecoding: Record<string, string> = {};
    const tokenKeys = ['accessToken', 'idToken', 'refreshToken'];
    tokenKeys.forEach((tokenKey) => {
      const resultForKey = stepResult[
        tokenKey as keyof typeof stepResult
      ] as unknown as string;
      if (!resultForKey) {
        return;
      }
      tokensForDecoding[tokenKey] = resultForKey;
    });
    const externalTokenPayloads =
      await this.getAuthService(authType).getPayloadsFromExternalTokens(
        tokensForDecoding
      );
    return { ...stepResult, ...externalTokenPayloads };
  }

  private async executeStep<AuthData>(
    data: IAMAuthenticationManagerExecuteStepData<AuthData>,
    options: IAMAuthenticationManagerExecuteStepOptions
  ): Promise<IAMAuthenticationManagerExecuteStepResult<User>> {
    const { logger, moduleName } = this;
    const {
      auth: { type: authType, ...authData },
      filters: userFilters,
      mainFilterField
    } = data;
    const { initiateStepResult, stepConfig, name: stepName } = options;
    const { cache: cacheSettings, validWithoutUser } = stepConfig;
    const hasFilters = Boolean(
      userFilters && Object.keys(userFilters).length > 0
    );
    const logPrefix = `[Domain.${moduleName}.AuthenticationManager][executeStep][${authType}][${stepName}]`;
    // 1. Find the user based on the provided filters, if enabled.
    const userDataBeforeAuth = await this.findUserBeforeStepAuth({
      hasFilters,
      logPrefix,
      mainFilterField,
      stepConfig,
      userFilters
    });
    const stepInputData: { data: unknown; options?: unknown } = {
      data: ld.cloneDeep(authData),
      options: this.buildStepInputOptions({
        initiateStepResult,
        mainFilterField,
        user: userDataBeforeAuth.user,
        userFilters
      })
    };
    // 2. Restore the cache, if configured.
    const cacheValuesToRestore = await this.getCacheValuesToRestore({
      cacheSettings,
      logPrefix,
      stepInputData
    });
    for (const cacheValue of cacheValuesToRestore) {
      const { inputName, overwrite, value } = cacheValue;
      stepInputData[inputName] = overwrite
        ? ld.merge(stepInputData[inputName], value)
        : ld.merge(value, stepInputData[inputName]);
    }
    // 3. Run the step method itself.
    const rawStepResult = await this.getAuthService(authType)[
      stepName as 'complete' | 'initiate'
    ](
      stepInputData.data as IAMAuthenticationCompleteData,
      (stepInputData.options || {}) as IAMAuthenticationCompleteOptions<User>
    );
    // 4. Process the step result
    this.assertValidStepResult(rawStepResult, logPrefix);
    // 5. If the step returns tokens and decoding is enabled, decode the reutrned tokens for payloads.
    const stepResult = await this.decodeStepResultTokens({
      authType,
      stepConfig,
      stepResult: rawStepResult
    });
    // 6. Find the user based on either the provided filters, or on the stepResult data, if enabled.
    const {
      runFindUserInExternalTokenPayloads,
      user: foundUser,
      userFilterField,
      userFilterValue
    } = await this.findUserAfterStepAuth({
      currentUserData: userDataBeforeAuth,
      hasFilters,
      mainFilterField,
      stepConfig,
      stepResult,
      userFilters
    });
    // 7. Create a user using the data from the tokens returned by the step execution, if enabled and there is no user found.
    let user = await this.resolveUserFromExternalTokens({
      authType,
      logPrefix,
      runFindUserInExternalTokenPayloads,
      stepConfig,
      stepResult,
      user: foundUser
    });
    if (validWithoutUser !== true && !user) {
      const userFilterLogText =
        userFilterField &&
        (typeof userFilterValue === 'string' ||
          typeof userFilterValue === 'number')
          ? `for ${userFilterField} ${userFilterValue} `
          : '';
      logger.info(
        `${logPrefix}[Part 7]: Login attempt failed ${userFilterLogText}- user not found.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    if (user && 'password' in user) {
      user.password = undefined;
    }
    // 8. Save the changes that the step made to the user data
    const { userDataToUpdate } = stepResult;
    let stepInputDataToCache = stepInputData;
    if (user && userDataToUpdate) {
      await this.updateUserData({ logPrefix, user, userDataToUpdate });
      user = Object.assign({}, user, userDataToUpdate);
      // the user found before the authentication is the step's context, so the next step has to get the changes too
      if (userDataBeforeAuth.user) {
        stepInputDataToCache = ld.merge({}, stepInputData, {
          options: { context: user }
        });
      }
    }
    // 9. Populate the cache, if configured
    await this.populateAuthCache({
      cacheSettings,
      logPrefix,
      stepInputData: stepInputDataToCache,
      stepResult
    });
    return { stepResult, user, userFilterField, userFilterValue };
  }

  protected async findUserAfterStepAuth(data: {
    currentUserData: IAMAuthenticationManagerStepUserData<User>;
    hasFilters: boolean;
    mainFilterField: string;
    stepConfig: AuthenticationStepSettings;
    stepResult: IAMAuthenticationManagerExecuteStepResult<User>['stepResult'];
    userFilters?: GenericObject;
  }): Promise<
    IAMAuthenticationManagerStepUserData<User> & {
      runFindUserInExternalTokenPayloads: boolean;
    }
  > {
    const {
      currentUserData,
      hasFilters,
      mainFilterField,
      stepConfig,
      stepResult,
      userFilters
    } = data;
    const noSearchResult = {
      ...currentUserData,
      runFindUserInExternalTokenPayloads: false
    };
    if (!stepConfig.findUser || stepConfig.findUserBeforeAuth) {
      return noSearchResult;
    }
    if (
      'findUserInAuthResultBy' in stepConfig &&
      stepConfig.findUserInAuthResultBy
    ) {
      const { userFieldName, resultFieldName } =
        stepConfig.findUserInAuthResultBy;
      const payloadFilterValue = getNested(stepResult, resultFieldName, {
        removeNestedFieldEscapeSign: true
      }).unifiedValue;
      const userFilterValue =
        typeof payloadFilterValue === 'undefined'
          ? currentUserData.userFilterValue
          : payloadFilterValue;
      if (typeof userFilterValue === 'undefined') {
        return { ...noSearchResult, userFilterField: userFieldName };
      }
      return {
        runFindUserInExternalTokenPayloads: false,
        user: await this.getUserForStepExecution({
          filters: { [userFieldName]: userFilterValue },
          mainFilterField: userFieldName
        }),
        userFilterField: userFieldName,
        userFilterValue
      };
    }
    if (
      'findUserInExternalTokenPayloads' in stepConfig &&
      stepConfig.findUserInExternalTokenPayloads
    ) {
      return { ...noSearchResult, runFindUserInExternalTokenPayloads: true };
    }
    if (!hasFilters || !userFilters) {
      return noSearchResult;
    }
    return {
      runFindUserInExternalTokenPayloads: false,
      user: await this.getUserForStepExecution({
        filters: userFilters,
        mainFilterField
      }),
      userFilterField: mainFilterField,
      userFilterValue: userFilters[mainFilterField]
    };
  }

  protected async findUserBeforeStepAuth(data: {
    hasFilters: boolean;
    logPrefix: string;
    mainFilterField: string;
    stepConfig: AuthenticationStepSettings;
    userFilters?: GenericObject;
  }): Promise<IAMAuthenticationManagerStepUserData<User>> {
    const { hasFilters, logPrefix, mainFilterField, stepConfig, userFilters } =
      data;
    if (!stepConfig.findUser || !stepConfig.findUserBeforeAuth) {
      return { user: null };
    }
    if (!hasFilters || !userFilters) {
      this.logger.info(
        `${logPrefix}[Part 1]: No filters provided for findUserBeforeToken=true.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const userFilterValue = userFilters[mainFilterField];
    const user = await this.getUserForStepExecution({
      filters: userFilters,
      mainFilterField
    });
    if (!user) {
      this.logger.info(
        `${logPrefix}[Part 1]: Login attempt failed for ${mainFilterField} ${String(userFilterValue)} - user not found.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    return { user, userFilterField: mainFilterField, userFilterValue };
  }

  protected getAccessTokenExpiry(data: {
    externalAccessToken?: string;
    refreshTokenExpiresIn?: number;
    stepResult: AuthenticationStepResult;
  }): { accessTokenExpiresIn: number; accessTokenTTL: number } {
    const { configProvider, moduleName } = this;
    const {
      accessTokenExpiryStorageTTLMultiplier,
      accessTokenExpiryTimeInMinutes
    } = configProvider.config.domain[moduleName] as AppConfigDomainIAM;
    const { externalAccessToken, refreshTokenExpiresIn, stepResult } = data;
    // the step results have the expiry in seconds
    const accessTokenExpiresIn =
      (externalAccessToken &&
        'accessTokenExpiresIn' in stepResult &&
        stepResult.accessTokenExpiresIn &&
        stepResult.accessTokenExpiresIn / Constants.SECONDS_IN_A_MINUTE) ||
      accessTokenExpiryTimeInMinutes ||
      Constants.DEFAULT_ACCESS_TOKEN_EXPIRY_TIME_IN_HOURS *
        Constants.MINUTES_IN_AN_HOUR;
    // the store's TTL is in seconds
    const accessTokenTTL =
      (refreshTokenExpiresIn ||
        accessTokenExpiresIn *
          (accessTokenExpiryStorageTTLMultiplier ||
            Constants.DEFAULT_ACCESS_TOKEN_STORAGE_TTL_MULTIPLIER)) *
      Constants.SECONDS_IN_A_MINUTE;
    return { accessTokenExpiresIn, accessTokenTTL };
  }

  protected getAuthCacheService(
    logPrefix: string
  ): DataEntityService<GenericObject> {
    const { dataUsersAuthCacheService, logger } = this;
    if (!dataUsersAuthCacheService) {
      logger.info(`${logPrefix}: dataUsersAuthCacheService not configured.`);
      throw new ApplicationError('Authentication failed.');
    }
    return dataUsersAuthCacheService;
  }

  async getAuthorizedUser(
    tokenContent:
      | DecodedTokenContent<IAMAuthenticationManagerUserTokenEnityFields>
      | undefined,
    options?: IAMAuthenticationManagerGetAuthorizedUserOptions
  ): Promise<IAMAuthenticationManagerGetAuthorizedUserResult> {
    const { domainUsersEntityService, logger } = this;
    const userId = tokenContent?.data?.userId;
    if (!userId) {
      logger.error('Missing userId in the tokenContent data.');
      return {
        errorCode:
          IAMAuthenticationManagerGetAuthorizedUserErrorCode.MissingUserId
      };
    }
    // use the bearer access/id token decoded payload for the user data, if configured this way
    const userFromToken = tokenContent.data?.user;
    if (userFromToken) {
      return { user: userFromToken };
    }
    if (!options?.localSearchEnabled) {
      return {};
    }
    const { defaultUserIdentifierField } = this.configProvider.config.domain[
      this.moduleName
    ] as AppConfigDomainIAM;
    const user = await domainUsersEntityService?.getUserWithPermissionsData({
      filters: { [defaultUserIdentifierField]: userId }
    });
    if (!user) {
      logger.error('Missing user data in the session.');
      return {
        errorCode:
          IAMAuthenticationManagerGetAuthorizedUserErrorCode.UserNotFound
      };
    }
    return { user };
  }

  protected getAuthService(
    authType: string
  ): IAMAuthenticationService<User, User> {
    const authService = this.authServices[authType];
    if (!authService) {
      this.logger.info(
        `[Domain.${this.moduleName}.AuthenticationManager][${authType}]: No authService ${authType} found.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    return authService;
  }

  protected async getCacheValuesToRestore(data: {
    cacheSettings: AuthenticationStepSettings['cache'];
    logPrefix: string;
    stepInputData: { data: unknown; options?: unknown };
  }): Promise<
    { inputName: 'data' | 'options'; overwrite?: boolean; value: unknown }[]
  > {
    const { cacheSettings, logPrefix, stepInputData } = data;
    if (!cacheSettings || !('use' in cacheSettings) || !cacheSettings.use) {
      return [];
    }
    const dataUsersAuthCacheService = this.getAuthCacheService(
      `${logPrefix}[Part 2]`
    );
    const cacheInput: { data: unknown; options: unknown } = {
      data: stepInputData.data,
      options: stepInputData.options
    };
    const cacheFilters = {
      [cacheSettings.settings.cacheFieldName]: getNested(
        cacheInput,
        cacheSettings.settings.inputFieldName
      ).unifiedValue
    };
    const cacheResult = await dataUsersAuthCacheService.findOne({
      filters: cacheFilters
    });
    const valuesToRestore: {
      inputName: 'data' | 'options';
      overwrite?: boolean;
      value: unknown;
    }[] = [];
    if (!cacheResult) {
      if (cacheSettings.required) {
        this.logger.info(
          `${logPrefix}[Part 2]: No cached values found for a step that requires them.`
        );
        throw new ApplicationError('Authentication failed.');
      }
      return valuesToRestore;
    }
    if (cacheSettings.deleteAfterUse) {
      await dataUsersAuthCacheService.delete({ filters: cacheFilters });
    }
    const cacheUseSettings = cacheSettings.use;
    for (const inputName in cacheUseSettings) {
      const { overwrite, use } =
        cacheUseSettings[inputName as keyof typeof cacheUseSettings]!;
      if (!use) {
        continue;
      }
      valuesToRestore.push({
        inputName: inputName as keyof typeof stepInputData,
        overwrite,
        value:
          getNested(cacheResult, inputName, {
            removeNestedFieldEscapeSign: true
          }).unifiedValue || {}
      });
    }
    return valuesToRestore;
  }

  protected getExternalTokens(data: {
    authType: string;
    stepConfig: AuthenticationStepSettings;
    stepResult: AuthenticationStepResult;
    userFilterField?: string;
    userFilterValue?: unknown;
  }): { externalAccessToken?: string; externalRefreshToken?: string } {
    const { logger, moduleName } = this;
    const {
      authType,
      stepConfig,
      stepResult,
      userFilterField,
      userFilterValue
    } = data;
    if (
      !('useReturnedTokens' in stepConfig) ||
      !stepConfig.useReturnedTokens ||
      !stepConfig.authReturnsTokens
    ) {
      return {};
    }
    // Make sure we have an accessToken in the response and set the access and refresh tokens in variables for later use.
    if (!stepResult.accessToken) {
      logger.info(
        `[Domain.${moduleName}.AuthenticationManager][${authType}]: Login attempt failed for ${userFilterField} ${String(userFilterValue)} - no accessToken returned from the authService and useReturnedTokens is set to true.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    return {
      externalAccessToken: stepResult.accessToken,
      externalRefreshToken: stepResult.refreshToken || undefined
    };
  }

  protected getPublicStepResultFields(
    stepConfig: AuthenticationStepSettings,
    stepResult: IAMAuthenticationManagerExecuteStepResult<User>['stepResult'],
    baseReturnData: IAMAuthenticationManagerAuthenticateReturnData<User>
  ): IAMAuthenticationManagerAuthenticateReturnData<User> {
    const returnData = ld.cloneDeep(baseReturnData);
    if (stepConfig.stepResultPublicFields?.length) {
      stepConfig.stepResultPublicFields.forEach((fieldName) => {
        setNested(
          returnData,
          fieldName,
          getNested(stepResult, fieldName, {
            removeNestedFieldEscapeSign: true
          }).unifiedValue,
          { removeNestedFieldEscapeSign: true }
        );
      });
    }
    return returnData;
  }

  protected getRefreshTokenExpiry(data: {
    externalRefreshToken?: string;
    rememberUser?: boolean;
    stepResult: AuthenticationStepResult;
  }): { refreshTokenExpiresIn?: number; refreshTokenTTL?: number } {
    const { configProvider, moduleName } = this;
    const {
      refreshTokenExpiryStorageTTLMultiplier,
      refreshTokenExpiryTimeInHours
    } = configProvider.config.domain[moduleName] as AppConfigDomainIAM;
    const { externalRefreshToken, rememberUser, stepResult } = data;
    let refreshTokenExpiresIn: number | undefined;
    if (
      externalRefreshToken &&
      'refreshTokenExpiresIn' in stepResult &&
      stepResult.refreshTokenExpiresIn
    ) {
      // the step results have the expiry in seconds
      refreshTokenExpiresIn =
        stepResult.refreshTokenExpiresIn / Constants.SECONDS_IN_A_MINUTE;
    } else if (!rememberUser) {
      refreshTokenExpiresIn =
        (refreshTokenExpiryTimeInHours
          ? refreshTokenExpiryTimeInHours
          : Constants.DEFAULT_REFRESH_TOKEN_EXPIRY_TIME_IN_HOURS) *
        Constants.MINUTES_IN_AN_HOUR;
    }
    if (!refreshTokenExpiresIn) {
      return { refreshTokenExpiresIn };
    }
    // the store's TTL is in seconds
    return {
      refreshTokenExpiresIn,
      refreshTokenTTL:
        refreshTokenExpiresIn *
        Constants.SECONDS_IN_A_MINUTE *
        (refreshTokenExpiryStorageTTLMultiplier ||
          Constants.DEFAULT_REFRESH_TOKEN_STORAGE_TTL_MULTIPLIER)
    };
  }

  protected async getUserForStepExecution(options: {
    filters: GenericObject;
    mainFilterField: string;
  }): Promise<IAMUserWithPermissionsData<User, unknown> | null> {
    const { configProvider, domainUsersEntityService, moduleName } = this;
    if (!domainUsersEntityService) {
      throw new ApplicationError(
        `[${moduleName}][AuthenticationManager] domainUsersEntityService not configured.`
      );
    }
    const { defaultUserIdentifierField } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { mainFilterField } = options;
    let filters: GenericObject = options.filters;
    let user: IAMUserWithPermissionsData<User, unknown> | null = null;
    if (mainFilterField === defaultUserIdentifierField) {
      filters = options.filters;
    } else {
      // Allow search by an extended range of filters, directly in the database.
      // This is needed because getUserWithPermissionsData will usually query the cache, where a
      // prmary key filter is mandatory.
      const mainFilterFieldResult = await domainUsersEntityService.findOne({
        filters
      });
      if (!mainFilterFieldResult.result) {
        return null;
      }
      filters = {
        [defaultUserIdentifierField]:
          mainFilterFieldResult.result[
            defaultUserIdentifierField as keyof typeof mainFilterFieldResult.result
          ]
      };
    }
    user = await domainUsersEntityService.getUserWithPermissionsData(
      { filters },
      { keepPassword: true }
    );
    return user;
  }

  protected async issueLocalTokens(data: {
    authType: string;
    externalAccessToken?: string;
    externalRefreshToken?: string;
    rememberUser?: boolean;
    step: AppConfigDomainIAMAuthenticationStep;
    stepConfig: AuthenticationStepSettings;
    stepResult: AuthenticationStepResult;
    user: IAMUserWithPermissionsData<User, unknown> | null;
    userFilterField?: string;
    userFilterValue?: unknown;
  }): Promise<IAMAuthenticationManagerAuthenticateReturnData<User>> {
    const { configProvider, logger, moduleName, tokenManager } = this;
    const { defaultUserIdentifierField } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const {
      authType,
      externalAccessToken,
      externalRefreshToken,
      rememberUser,
      step,
      stepConfig,
      stepResult,
      user,
      userFilterField,
      userFilterValue
    } = data;
    if (!tokenManager) {
      throw new ApplicationError(
        `[${moduleName}][AuthenticationManager] tokenManager not configured.`
      );
    }
    if (!user) {
      logger.info(
        `[Domain.${moduleName}.AuthenticationManager][${authType}]: Login attempt failed at step ${step} - user is required when issueTokens is set to true.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const useExternalTokenAsLocal =
      'useReturnedTokensAsLocal' in stepConfig &&
      stepConfig.useReturnedTokensAsLocal;
    const userIdentifierValue = user[defaultUserIdentifierField as keyof User];
    let refreshToken: string | undefined;
    let refreshTokenExpiresIn: number | undefined;
    // 6.1. Create a local refresh token and save it. The payload contains the external refresh token, if it exists.
    if (externalRefreshToken || !externalAccessToken) {
      const refreshTokenExpiry = this.getRefreshTokenExpiry({
        externalRefreshToken,
        rememberUser,
        stepResult
      });
      refreshTokenExpiresIn = refreshTokenExpiry.refreshTokenExpiresIn;
      const {
        result: { token: localRefreshToken }
      } = await tokenManager.create(
        {
          authService: authType,
          externalToken: externalRefreshToken,
          type: TokenType.Refresh,
          [IAMAuthenticationManagerUserTokenUserIdentifier.FieldName]:
            userIdentifierValue
        },
        {
          expiresInMinutes: refreshTokenExpiresIn,
          identifierDataField:
            IAMAuthenticationManagerUserTokenUserIdentifier.FieldName,
          persist: true,
          tokenContentOnlyFields: ['externalToken'],
          ttl: refreshTokenExpiry.refreshTokenTTL,
          useExternalTokenAsLocal
        }
      );
      refreshToken = localRefreshToken;
    }
    // 6.2. Create a local access token and save it. The payload contains the external access token, if it exists.
    const { accessTokenExpiresIn, accessTokenTTL } = this.getAccessTokenExpiry({
      externalAccessToken,
      refreshTokenExpiresIn,
      stepResult
    });
    const {
      result: { token: accessToken }
    } = await tokenManager.create(
      {
        // a consumer of these tokens renews them through its auth service with the same name
        authService: authType,
        externalToken: externalAccessToken,
        refreshToken,
        type: TokenType.Access,
        [IAMAuthenticationManagerUserTokenUserIdentifier.FieldName]:
          userIdentifierValue
      },
      {
        expiresInMinutes: accessTokenExpiresIn,
        identifierDataField:
          IAMAuthenticationManagerUserTokenUserIdentifier.FieldName,
        persist: true,
        tokenContentOnlyFields: ['externalToken', 'refreshToken'],
        ttl: accessTokenTTL,
        useExternalTokenAsLocal
      }
    );
    // 6.3. Create an idToken. The payload contains the user with permissions data
    const publicUser = { ...user };
    const authServiceList = Object.values(this.authServices);
    for (const authService of authServiceList) {
      if (!authService) {
        continue;
      }
      const fieldNames = authService.getUserSecretFields();
      for (const fieldName of fieldNames) {
        Reflect.deleteProperty(publicUser, fieldName);
      }
    }
    const {
      result: { token: idToken }
    } = await tokenManager.create(
      {
        accessToken,
        type: TokenType.Id,
        user: publicUser,
        [IAMAuthenticationManagerUserTokenUserIdentifier.FieldName]:
          userIdentifierValue
      },
      {
        expiresInMinutes: accessTokenExpiresIn,
        identifierDataField:
          IAMAuthenticationManagerUserTokenUserIdentifier.FieldName,
        persist: true,
        tokenContentOnlyFields: ['accessToken', 'user'],
        ttl: accessTokenTTL
      }
    );
    logger.info(
      `[Domain.${moduleName}.AuthenticationManager][${authType}]: Login attempt successful for ${userFilterField} ${String(userFilterValue)}.`
    );
    return { accessToken, idToken, refreshToken, user: publicUser };
  }

  protected async populateAuthCache(data: {
    cacheSettings: AuthenticationStepSettings['cache'];
    logPrefix: string;
    stepInputData: { data: unknown; options?: unknown };
    stepResult: IAMAuthenticationManagerExecuteStepResult<User>['stepResult'];
  }): Promise<void> {
    const { cacheSettings, logPrefix, stepInputData, stepResult } = data;
    // without MFA, the completion step runs in the same call without the cache, so an entry would only be a leftover
    // that a separate completion call could use without the initiation step
    if (
      !cacheSettings ||
      !('populate' in cacheSettings) ||
      !cacheSettings.populate ||
      !stepResult.mfaUsed
    ) {
      return;
    }
    const dataUsersAuthCacheService = this.getAuthCacheService(
      `${logPrefix}[Part 7]`
    );
    const cacheInput: GenericObject = {
      data: stepInputData.data,
      options: stepInputData.options,
      result: stepResult
    };
    const cacheData: GenericObject = {};
    const cachePopulateSettings = cacheSettings.populate;
    for (const inputName in cachePopulateSettings) {
      const inputSettings =
        cachePopulateSettings[inputName as keyof typeof cachePopulateSettings];
      if (Array.isArray(inputSettings)) {
        const innerInputItem: GenericObject = {};
        inputSettings.forEach((inputItemSettings) => {
          const { cacheFieldName, inputFieldName } = inputItemSettings;
          setNested(
            innerInputItem,
            cacheFieldName,
            getNested(cacheInput, inputFieldName, {
              removeNestedFieldEscapeSign: true
            }).unifiedValue
          );
        });
        cacheData[inputName] = innerInputItem;
        continue;
      }
      cacheData[inputName] = cacheInput[inputName];
    }
    await dataUsersAuthCacheService.create(
      {
        ...cacheData,
        [cacheSettings.settings.cacheFieldName]: getNested(
          cacheInput,
          cacheSettings.settings.inputFieldName
        ).unifiedValue
      },
      { onConflict: DataSaveOnConflict.Update }
    );
  }

  async renewTokens(
    data: IAMAuthenticationManagerRenewTokensData
  ): Promise<IAMAuthenticationManagerRenewTokensResult> {
    const { logger, moduleName, tokenManager } = this;
    if (!tokenManager) {
      throw new ApplicationError(
        `[${moduleName}][AuthenticationManager] tokenManager not configured.`
      );
    }
    const { newAccessToken, newIdToken, newRefreshToken } =
      await tokenManager.verifyAccessToken(data.accessToken, {
        accessTokenDataRefreshTokenField: 'refreshToken',
        deleteFromStoreIfExpired: true,
        identifierDataField:
          IAMAuthenticationManagerUserTokenUserIdentifier.FieldName,
        persistNewToken: true,
        refreshToken: data.refreshToken
      });
    if (!newAccessToken) {
      logger.info(
        `[Domain.${moduleName}.AuthenticationManager]: Token renewal failed - the access token hasn't expired.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    return { newAccessToken, newIdToken, newRefreshToken };
  }

  protected async resolveUserFromExternalTokens(data: {
    authType: string;
    logPrefix: string;
    runFindUserInExternalTokenPayloads: boolean;
    stepConfig: AuthenticationStepSettings;
    stepResult: IAMAuthenticationManagerExecuteStepResult<User>['stepResult'];
    user: IAMUserWithPermissionsData<User, unknown> | null;
  }): Promise<IAMUserWithPermissionsData<User, unknown> | null> {
    const { configProvider, domainUsersEntityService, logger, moduleName } =
      this;
    const {
      authType,
      logPrefix,
      runFindUserInExternalTokenPayloads,
      stepConfig,
      stepResult,
      user
    } = data;
    const createUser = 'createUser' in stepConfig && stepConfig.createUser;
    if (user || (!createUser && !runFindUserInExternalTokenPayloads)) {
      return user;
    }
    const userData = await this.getAuthService(
      authType
    ).getUserDataFromExternalTokenPayloads(
      stepResult as IAMAuthenticationGetUserDataFromExternalTokenPayloadsData
    );
    if (createUser && userData) {
      if (!domainUsersEntityService) {
        logger.info(
          `${logPrefix}[Part 7]: domainUsersEntityService not configured.`
        );
        throw new ApplicationError('Authentication failed.');
      }
      const { defaultUserIdentifierField } = configProvider.config.domain[
        moduleName
      ] as AppConfigDomainIAM;
      const { result: createdUser } = await domainUsersEntityService.create(
        userData as unknown as Data['Create']
      );
      return await domainUsersEntityService.getUserWithPermissionsData(
        {
          filters: {
            [defaultUserIdentifierField]:
              createdUser[
                defaultUserIdentifierField as keyof typeof createdUser
              ]
          }
        },
        { keepPassword: false }
      );
    }
    if (runFindUserInExternalTokenPayloads) {
      return userData as unknown as IAMUserWithPermissionsData<User, unknown>;
    }
    return user;
  }

  protected async runAuthenticationSteps<AuthData>(
    options: IAMAuthenticationManagerAuthenticateOptions<AuthData>
  ): Promise<
    IAMAuthenticationManagerExecuteStepResult<User> & {
      issueTokens: boolean;
      step: AppConfigDomainIAMAuthenticationStep;
      stepConfig: AuthenticationStepSettings;
    }
  > {
    // 2. Get the user-specific configuration from the authService.
    const authServiceBehaviorConfig = this.getAuthService(
      options.auth.type
    ).getUserAuthenticationConfig();
    // 3. Prepare the step behavior based on the configuration - the initiate step is assumed implicitly.
    const isCompleteStep =
      options.step === AppConfigDomainIAMAuthenticationStep.Complete;
    let issueTokens = isCompleteStep;
    let step = isCompleteStep
      ? AppConfigDomainIAMAuthenticationStep.Complete
      : AppConfigDomainIAMAuthenticationStep.Initiate;
    let stepConfig: AuthenticationStepSettings =
      authServiceBehaviorConfig[step];
    let userFilterField: string | undefined;
    let userFilterValue: unknown;
    // 3. Run the authentication method itself.
    let { stepResult, user, ...otherStepData } = await this.executeStep(
      options,
      {
        name: step,
        stepConfig
      }
    );
    // 4. Run the final step, if this is the first step no mfa has been used.
    if (
      step === AppConfigDomainIAMAuthenticationStep.Initiate &&
      !stepResult.mfaUsed
    ) {
      issueTokens = true;
      if (
        !(
          'skipCompleteStepAllowedOnNoMFA' in stepConfig &&
          stepConfig.skipCompleteStepAllowedOnNoMFA
        )
      ) {
        step = AppConfigDomainIAMAuthenticationStep.Complete;
        stepConfig = authServiceBehaviorConfig[step];
        const finalStepData = await this.executeStep(options, {
          initiateStepResult: stepResult,
          name: step,
          stepConfig: ld.omit(stepConfig, 'cache')
        });
        stepResult = ld.merge(
          ld.omit(stepResult, ['mfaUsed', 'mfaValid', 'valid']),
          finalStepData.stepResult
        );
        user = user ?? finalStepData.user;
        userFilterField = finalStepData.userFilterField;
        userFilterValue = finalStepData.userFilterValue;
      }
    }
    if (!userFilterField && otherStepData.userFilterField) {
      userFilterField = otherStepData.userFilterField;
    }
    if (!userFilterValue && otherStepData.userFilterValue) {
      userFilterValue = otherStepData.userFilterValue;
    }
    return {
      issueTokens,
      step,
      stepConfig,
      stepResult,
      user,
      userFilterField,
      userFilterValue
    };
  }

  protected async updateUserData(data: {
    logPrefix: string;
    user: IAMUserWithPermissionsData<User, unknown>;
    userDataToUpdate: GenericObject;
  }): Promise<void> {
    const { configProvider, domainUsersEntityService, logger, moduleName } =
      this;
    const { logPrefix, user, userDataToUpdate } = data;
    if (!domainUsersEntityService) {
      logger.info(
        `${logPrefix}[Part 8]: domainUsersEntityService not configured.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const { defaultUserIdentifierField } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    await domainUsersEntityService.update(userDataToUpdate as Data['Update'], {
      filters: {
        [defaultUserIdentifierField]:
          user[defaultUserIdentifierField as keyof typeof user]
      }
    });
  }
}
