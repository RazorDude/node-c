import crypto from 'node:crypto';

import {
  AppConfigDomainIAM,
  AppConfigDomainIAMAuthenticationStep,
  ApplicationError,
  ConfigProviderService,
  LoggerService
} from '@node-c/core';

import ld from 'lodash';

import { IAMAuthenticationService } from '../authentication/iam.authentication.service.js';
import { IAMMFAType } from '../mfa/iam.mfa.definitions.js';
import { IAMMFAService } from '../mfa/iam.mfa.service.js';

import {
  IAMAuthenticationUserLocalCompleteData,
  IAMAuthenticationUserLocalCompleteOptions,
  IAMAuthenticationUserLocalCompleteResult,
  IAMAuthenticationUserLocalGetUserAuthenticationConfigResult,
  IAMAuthenticationUserLocalInitiateData,
  IAMAuthenticationUserLocalInitiateOptions,
  IAMAuthenticationUserLocalInitiateResult
} from './iam.authenticationUserLocal.definitions.js';

/**
 * A service for authentication using a local user and password.
 *
 * This service is intended for use by the consumer environment.
 */
export class IAMAuthenticationUserLocalService<
  CompleteContext extends object,
  InitiateContext extends object
> extends IAMAuthenticationService<CompleteContext, InitiateContext> {
  // oxlint-disable-next-line eslint/max-params -- DI in constructor.
  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    moduleName: string,
    serviceName: string,
    protected mfaServices?: Partial<
      Record<IAMMFAType, IAMMFAService<object, object>>
    >
  ) {
    super(configProvider, logger, moduleName, serviceName);
    this.isLocal = true;
  }

  async complete(
    data: IAMAuthenticationUserLocalCompleteData,
    options: IAMAuthenticationUserLocalCompleteOptions<CompleteContext>
  ): Promise<IAMAuthenticationUserLocalCompleteResult> {
    const { configProvider, logger, moduleName, mfaServices, serviceName } =
      this;
    const { defaultUserIdentifierField } = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { mfaType } = data;
    const { context, initiateStepResult, mfaOptions } = options;
    const userIdentifierField =
      options.contextIdentifierField || defaultUserIdentifierField;
    const userIdentifierValue =
      context[userIdentifierField as keyof CompleteContext];
    // the password is checked in the initiation step, so on its own the completion step is only valid as the MFA step
    if (!mfaType) {
      if (initiateStepResult) {
        return { mfaUsed: false, mfaValid: false, valid: true };
      }
      logger.error(
        `[${moduleName}][${serviceName}]: Login attempt failed for user "${String(userIdentifierValue)}" - no MFA type provided for the completion step.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const mfaService = mfaServices?.[mfaType];
    if (!mfaService) {
      logger.error(
        `[${moduleName}][${serviceName}]: Login attempt failed for user "${String(userIdentifierValue)}" - MFA service ${mfaType} not configured.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const mfaResult = await mfaService.complete(data, {
      ...(mfaOptions || {}),
      context
    });
    return {
      mfaPublicData: mfaResult.publicData,
      mfaUsed: true,
      mfaValid: mfaResult.valid,
      userDataToUpdate: mfaResult.userDataToUpdate,
      valid: true
    };
  }

  getUserAuthenticationConfig(): IAMAuthenticationUserLocalGetUserAuthenticationConfigResult {
    const { configProvider, moduleName, serviceName } = this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { steps } = moduleConfig.authServiceSettings![serviceName];
    const defaultConfig: IAMAuthenticationUserLocalGetUserAuthenticationConfigResult =
      {
        [AppConfigDomainIAMAuthenticationStep.Complete]: {
          cache: {
            deleteAfterUse: true,
            required: true,
            settings: {
              // we call the user's id "state" here, since "state" is also used as the cache key for the oauth2 flow
              cacheFieldName: 'state',
              inputFieldName: 'options.context.id'
            },
            use: {
              options: { overwrite: true, use: true }
            }
          },
          findUser: true,
          findUserBeforeAuth: true,
          stepResultPublicFields: ['mfaPublicData'],
          validWithoutUser: false
        },
        [AppConfigDomainIAMAuthenticationStep.Initiate]: {
          cache: {
            populate: {
              options: [
                { cacheFieldName: 'context', inputFieldName: 'options.context' }
              ]
            },
            settings: {
              // we call the user's id "state" here, since "state" is also used as the cache key for the oauth2 flow
              cacheFieldName: 'state',
              inputFieldName: 'options.context.id'
            }
          },
          findUser: true,
          findUserBeforeAuth: true,
          stepResultPublicFields: ['mfaPublicData'],
          validWithoutUser: false
        }
      };
    return ld.merge(defaultConfig, steps);
  }

  getUserSecretFields(): string[] {
    const userSecretFields = ['password'];
    const mfaServiceList = Object.values(this.mfaServices || {});
    for (const mfaService of mfaServiceList) {
      userSecretFields.push(...mfaService.userSecretFields);
    }
    return userSecretFields;
  }

  async initiate(
    data: IAMAuthenticationUserLocalInitiateData,
    options: IAMAuthenticationUserLocalInitiateOptions<InitiateContext>
  ): Promise<IAMAuthenticationUserLocalInitiateResult> {
    const { configProvider, logger, moduleName, mfaServices, serviceName } =
      this;
    const moduleConfig = configProvider.config.domain[
      moduleName
    ] as AppConfigDomainIAM;
    const { secretKeyHMACAlgorithm, hashingSecret } =
      moduleConfig.authServiceSettings![serviceName].secretKey!;
    const { password: authPassword, ...mfaData } = data;
    const { mfaType } = mfaData;
    const {
      context,
      context: { password: userPassword },
      mfaOptions
    } = options;
    const userIdentifierField =
      options.contextIdentifierField || moduleConfig.defaultUserIdentifierField;
    const userIdentifierValue =
      context[userIdentifierField as keyof InitiateContext];
    let wrongPassword = false;
    if (secretKeyHMACAlgorithm && hashingSecret && userPassword) {
      const computedPassword = crypto
        .createHmac(secretKeyHMACAlgorithm, hashingSecret)
        .update(`${authPassword}`)
        .digest('hex')
        .toString();
      if (computedPassword !== userPassword) {
        wrongPassword = true;
      }
    } else {
      wrongPassword = true;
      logger.error(
        `[${moduleName}][${serviceName}]: secretKeyHMACAlgorithm, hashingSecret and/or userPassword not provided.`
      );
    }
    if (wrongPassword) {
      logger.error(
        `[${moduleName}][${serviceName}]: Login attempt failed for user "${String(userIdentifierValue)}" - wrong password.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    if (!mfaType) {
      if (context.mfaIsEnabled) {
        logger.error(
          `[${moduleName}][${serviceName}]: Login attempt failed for user "${String(userIdentifierValue)}" - the user has MFA enabled, but no MFA type was provided.`
        );
        throw new ApplicationError('Authentication failed.');
      }
      return { mfaUsed: false, mfaValid: false, valid: true };
    }
    const mfaService = mfaServices?.[mfaType];
    if (!mfaService) {
      logger.error(
        `[${moduleName}][${serviceName}]: Login attempt failed for user "${String(userIdentifierValue)}" - MFA service ${mfaType} not configured.`
      );
      throw new ApplicationError('Authentication failed.');
    }
    const mfaResult = await mfaService.initiate(mfaData, {
      ...(mfaOptions || {}),
      context
    });
    return {
      mfaPublicData: mfaResult.publicData,
      mfaUsed: true,
      mfaValid: mfaResult.valid,
      userDataToUpdate: mfaResult.userDataToUpdate,
      valid: true
    };
  }
}
