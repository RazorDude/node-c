/* oxlint-disable eslint/require-await -- Abstract methods and false positives. */
import crypto from 'node:crypto';

import { Inject } from '@nestjs/common';

import {
  ApplicationError,
  GenericObject,
  LoggerService,
  getNested,
  setNested
} from '@node-c/core';

import ld from 'lodash';

import { DecodedTokenContent } from '../tokenManager/iam.tokenManager.definitions.js';
import { IAMTokenManagerService } from '../tokenManager/iam.tokenManager.service.js';

import {
  IAMAuthorizationCheckErrorCode,
  type IAMAuthorizationStaticCheckAccessOptions,
  type IAMAuthorizationStaticCheckAccessResult,
  type IAMAuthorizationUser,
  type IAMAuthorizeApiKeyData,
  type IAMAuthorizeApiKeyOptions,
  type IAMPermission
} from './iam.authorization.definitions.js';

export class IAMAuthorizationService<
  TokenManager extends IAMTokenManagerService<object> =
    IAMTokenManagerService<object>
> {
  @Inject(LoggerService)
  protected logger: LoggerService;

  constructor(protected tokenManager?: TokenManager) {}

  protected static applyAllowedData(
    data: object,
    allowedData?: GenericObject
  ): GenericObject {
    const dataToBeMutated: GenericObject = {};
    if (!allowedData || Object.keys(allowedData).length === 0) {
      return dataToBeMutated;
    }
    const values = IAMAuthorizationService.matchInputValues(data, allowedData);
    for (const key in values) {
      dataToBeMutated[key] = values[key];
      setNested(data, key, values[key], {
        removeNestedFieldEscapeSign: true
      });
    }
    return dataToBeMutated;
  }

  protected static applyForbiddenData(
    data: object,
    forbiddenData?: GenericObject
  ): GenericObject {
    const dataToBeMutated: GenericObject = {};
    if (!forbiddenData || Object.keys(forbiddenData).length === 0) {
      return dataToBeMutated;
    }
    const values = IAMAuthorizationService.matchInputValues(
      data,
      forbiddenData
    );
    for (const key in values) {
      dataToBeMutated[key] = undefined;
      setNested(data, key, undefined, {
        removeNestedFieldEscapeSign: true
      });
    }
    return dataToBeMutated;
  }

  async authorizeApiKey(
    data: IAMAuthorizeApiKeyData,
    options: IAMAuthorizeApiKeyOptions
  ): Promise<{ valid: boolean }> {
    const { logger } = this;
    const { apiKey, signature, signatureContent } = data;
    const {
      config: { apiKey: expectedApiKey, apiSecret, apiSecretAlgorithm }
    } = options;
    if (!apiKey) {
      logger.error('Missing api key.');
      return { valid: false };
    }
    if (apiKey !== expectedApiKey) {
      logger.error('Invalid api key.');
      return { valid: false };
    }
    if (apiSecret && apiSecretAlgorithm) {
      if (!signature) {
        logger.error('Missing authorization signature.');
        return { valid: false };
      }
      if (!signatureContent) {
        logger.error('Missing authorization signature content.');
        return { valid: false };
      }
      const calcualtedSignature = crypto
        .createHmac(apiSecretAlgorithm, apiSecret)
        .update(signatureContent)
        .digest('hex');
      if (calcualtedSignature !== signature) {
        logger.error(
          `Invalid signature provided. Expected: ${calcualtedSignature}. Provided: ${signature}`
        );
        return { valid: false };
      }
    }
    return { valid: true };
  }

  async authorizeBearer<UserTokenEnityFields = unknown>(
    data: { authToken?: string; refreshToken?: string },
    options?: { identifierDataField?: string }
  ): Promise<{
    newAccessToken?: string;
    newIdToken?: string;
    newRefreshToken?: string;
    tokenContent?: DecodedTokenContent<UserTokenEnityFields>;
    valid: boolean;
  }> {
    const { logger, tokenManager } = this;
    const { authToken, refreshToken } = data;
    const { identifierDataField } = options || {};
    if (!tokenManager) {
      logger.error('Token manager not configured.');
      return { valid: false };
    }
    if (!authToken) {
      logger.error('Missing authorization token.');
      return { valid: false };
    }
    let newAccessToken: string | undefined;
    let newIdToken: string | undefined;
    let newRefreshToken: string | undefined;
    let tokenContent: DecodedTokenContent<UserTokenEnityFields> | undefined;
    try {
      const tokenRes = await tokenManager.verifyAccessToken(authToken, {
        accessTokenDataRefreshTokenField: 'refreshToken',
        deleteFromStoreIfExpired: true,
        identifierDataField,
        persistNewToken: true,
        refreshToken
      });
      tokenContent =
        tokenRes.content as unknown as DecodedTokenContent<UserTokenEnityFields>;
      if (tokenRes.newAccessToken) {
        newAccessToken = tokenRes.newAccessToken;
      }
      if (tokenRes.newIdToken) {
        newIdToken = tokenRes.newIdToken;
      }
      if (tokenRes.newRefreshToken) {
        newRefreshToken = tokenRes.newRefreshToken;
      }
    } catch (e) {
      // an error passed first is serialized with its message and stack, which plain errors lose as context
      logger.error(e, 'Failed to parse the access or refresh token.');
      return { valid: false };
    }
    return {
      newAccessToken,
      newIdToken,
      newRefreshToken,
      tokenContent,
      valid: true
    };
  }

  static checkAccess<InputData = GenericObject>(
    inputData: InputData,
    user: IAMAuthorizationUser<unknown>,
    options: IAMAuthorizationStaticCheckAccessOptions
  ): IAMAuthorizationStaticCheckAccessResult {
    const { moduleName, resourceContext, resource } = options;
    if (resource && !resourceContext) {
      throw new ApplicationError(
        '[IAMAuthorizationService.checkAccess]: A resourceContext is required when providing a resource value.'
      );
    }
    const hasResource = Boolean(resource);
    // check the access to the found permissions
    const mutatedInputData = ld.cloneDeep(inputData);
    const usedPermissions: GenericObject<IAMPermission<unknown>> = {};
    const { currentPermissions } = user;
    let hasAccess = false;
    let inputDataToBeMutated: GenericObject = {};
    let noMatchForResource = false;
    let permissionsCount = 0;
    let permissionsForDifferentModules = 0;
    let permissionsForDifferentContexts = 0;
    for (const apId in currentPermissions) {
      const apData = currentPermissions[apId];
      permissionsCount++;
      // RBAC - check whether the user has general access to the module.
      if (moduleName !== apData.moduleName) {
        permissionsForDifferentModules++;
        continue;
      }
      // RBAC - check whether the user has general access to the resource.
      if (
        hasResource &&
        !IAMAuthorizationService.permissionMatchesResource(
          apData,
          resource,
          resourceContext
        )
      ) {
        permissionsForDifferentContexts++;
        continue;
      }
      noMatchForResource = true;
      // FGA - check whether the user has access based on specific input and user fields.
      const fgaData = IAMAuthorizationService.evaluatePermissionFGA(
        mutatedInputData,
        apData,
        user
      );
      hasAccess = fgaData.hasAccess;
      if (!hasAccess) {
        continue;
      }
      inputDataToBeMutated = ld.merge(
        inputDataToBeMutated,
        fgaData.inputDataToBeMutated
      );
      usedPermissions[apId] = apData;
      break;
    }
    const returnData: IAMAuthorizationStaticCheckAccessResult = {
      hasAccess,
      inputDataToBeMutated,
      noMatchForResource,
      permissions: usedPermissions
    };
    if (!hasAccess) {
      returnData.errorCode = IAMAuthorizationService.getCheckAccessErrorCode({
        permissionsCount,
        permissionsForDifferentContexts,
        permissionsForDifferentModules
      });
    }
    return returnData;
  }

  async checkAccessWithStorage(): Promise<void> {
    throw new ApplicationError(
      '[IAMAuthorizationService.checkAccessWithStorage]: Method not implemented.'
    );
  }

  protected static evaluatePermissionFGA(
    inputData: unknown,
    permission: IAMPermission<unknown>,
    user: IAMAuthorizationUser<unknown>
  ): { hasAccess: boolean; inputDataToBeMutated: GenericObject } {
    const {
      allowedInputData,
      forbiddenInputData,
      inputDataFieldName,
      requiredStaticData,
      userFieldName
    } = permission;
    const noAccess = { hasAccess: false, inputDataToBeMutated: {} };
    const innerMutatedInputData = ld.cloneDeep(inputData) as GenericObject;
    // 1. Required static data
    if (
      !IAMAuthorizationService.hasRequiredStaticData(
        innerMutatedInputData,
        user,
        requiredStaticData
      )
    ) {
      return noAccess;
    }
    let innerInputDataToBeMutated: GenericObject = {};
    // 2. User field data vs input field data.
    if (userFieldName && inputDataFieldName) {
      const userFieldData = IAMAuthorizationService.matchUserFieldToInput({
        inputData: innerMutatedInputData,
        inputDataFieldName,
        user,
        userFieldName
      });
      if (!userFieldData.hasAccess) {
        return noAccess;
      }
      innerInputDataToBeMutated = userFieldData.inputDataToBeMutated;
    }
    // 3. Input data whitelist
    // WARNING: In an expressjs v5+ environment, this will only work properly if the query is mutable
    innerInputDataToBeMutated = {
      ...innerInputDataToBeMutated,
      ...IAMAuthorizationService.applyAllowedData(
        innerMutatedInputData,
        allowedInputData
      )
    };
    // 4. Input data blacklist
    innerInputDataToBeMutated = {
      ...innerInputDataToBeMutated,
      ...IAMAuthorizationService.applyForbiddenData(
        innerMutatedInputData,
        forbiddenInputData
      )
    };
    return { hasAccess: true, inputDataToBeMutated: innerInputDataToBeMutated };
  }

  static filterOutputData(
    permissions: GenericObject<IAMPermission<unknown>> | undefined,
    data: unknown
  ): unknown {
    if (
      !permissions ||
      typeof data !== 'object' ||
      data === null ||
      data instanceof Date
    ) {
      return data;
    }
    const filteredData = ld.cloneDeep(data);
    const { outputDataToBeMutated } = IAMAuthorizationService.processOutputData(
      permissions,
      filteredData
    );
    for (const key in outputDataToBeMutated) {
      setNested(filteredData, key, outputDataToBeMutated[key]);
    }
    return filteredData;
  }

  protected static getCheckAccessErrorCode(data: {
    permissionsCount: number;
    permissionsForDifferentContexts: number;
    permissionsForDifferentModules: number;
  }): IAMAuthorizationCheckErrorCode {
    const {
      permissionsCount,
      permissionsForDifferentContexts,
      permissionsForDifferentModules
    } = data;
    if (
      permissionsCount === 0 ||
      permissionsForDifferentModules === permissionsCount
    ) {
      return IAMAuthorizationCheckErrorCode.RBACNoAccessToModule;
    }
    if (permissionsForDifferentContexts === permissionsCount) {
      return IAMAuthorizationCheckErrorCode.RBACNoAccessToResource;
    }
    return IAMAuthorizationCheckErrorCode.FGANoAccess;
  }

  static getValuesForTesting(valueToTest: unknown): unknown[] {
    const values = [
      valueToTest, // the value as-is
      Number.parseInt(valueToTest as string, 10), // the int equivalent of the value
      Number.parseFloat(valueToTest as string) // the float equivalent of the value
    ];
    // the boolean equivalent of the values
    if (valueToTest === 'true') {
      values.push(true);
    } else if (valueToTest === 'false') {
      values.push(false);
    }
    return values;
  }

  protected static hasRequiredStaticData(
    inputData: GenericObject,
    user: IAMAuthorizationUser<unknown>,
    requiredStaticData?: GenericObject
  ): boolean {
    for (const fieldName in requiredStaticData) {
      if (
        !IAMAuthorizationService.testValue(
          getNested({ inputData, user }, fieldName, {
            removeNestedFieldEscapeSign: true
          }).unifiedValue,
          requiredStaticData[fieldName]
        )
      ) {
        return false;
      }
    }
    return true;
  }

  static matchInputValues(input: object, values: GenericObject): GenericObject {
    const matchedValues: GenericObject = {};
    for (const fieldName in values) {
      const { paths: valuePaths, values: foundValues } = getNested(
        input,
        fieldName,
        {
          removeNestedFieldEscapeSign: true
        }
      );
      const allowedValue = values[fieldName];
      const allowedValues = Array.isArray(allowedValue)
        ? allowedValue
        : [allowedValue];
      valuePaths.forEach((valuePath, valuePathIndex) => {
        const valuesToSet: unknown[] = [];
        const valueAtIndex = foundValues[valuePathIndex];
        let valueIsArray = false;
        let valuesToCheck: unknown[] = [];
        if (Array.isArray(valueAtIndex)) {
          valuesToCheck = valueAtIndex;
          valueIsArray = true;
        } else {
          valuesToCheck.push(valueAtIndex);
        }
        valuesToCheck.forEach((valueToCheck) => {
          for (const j in allowedValues) {
            if (
              IAMAuthorizationService.testValue(valueToCheck, allowedValues[j])
            ) {
              valuesToSet.push(valueToCheck);
              break;
            }
          }
        });
        if (valuesToSet.length === 0) {
          matchedValues[valuePath] = undefined;
          return;
        }
        matchedValues[valuePath] = valueIsArray ? valuesToSet : valuesToSet[0];
      });
    }
    return matchedValues;
  }

  protected static matchUserFieldToInput(data: {
    inputData: GenericObject;
    inputDataFieldName: string;
    user: IAMAuthorizationUser<unknown>;
    userFieldName: string;
  }): { hasAccess: boolean; inputDataToBeMutated: GenericObject } {
    const { inputData, inputDataFieldName, user, userFieldName } = data;
    const noAccess = { hasAccess: false, inputDataToBeMutated: {} };
    const { paths: inputFieldPaths, unifiedValue: inputFieldValue } = getNested(
      inputData,
      inputDataFieldName,
      {
        removeNestedFieldEscapeSign: true
      }
    );
    const { unifiedValue: userFieldValue } = getNested(user, userFieldName, {
      removeNestedFieldEscapeSign: true
    });
    if (typeof userFieldValue === 'undefined') {
      return noAccess;
    }
    if (typeof inputFieldValue === 'undefined') {
      setNested(inputData, inputDataFieldName, userFieldValue, {
        removeNestedFieldEscapeSign: true,
        setNestedArraysPerIndex: inputFieldPaths.length > 1
      });
      return {
        hasAccess: true,
        inputDataToBeMutated: { [inputDataFieldName]: userFieldValue }
      };
    }
    // for array inputs, this is the array of matching values; for single-value inputs, it's the matching
    // value itself (which can be a number, so checking its length would deny access for a valid match);
    // in both cases, it's undefined when nothing matches
    const allowedValues = IAMAuthorizationService.matchInputValues(inputData, {
      [inputDataFieldName]: userFieldValue
    })[inputDataFieldName];
    if (typeof allowedValues === 'undefined') {
      return noAccess;
    }
    if (!Array.isArray(inputFieldValue)) {
      return { hasAccess: true, inputDataToBeMutated: {} };
    }
    setNested(inputData, inputDataFieldName, allowedValues, {
      removeNestedFieldEscapeSign: true
    });
    return {
      hasAccess: true,
      inputDataToBeMutated: { [inputDataFieldName]: allowedValues }
    };
  }

  protected static permissionMatchesResource(
    permission: IAMPermission<unknown>,
    resource: string | undefined,
    resourceContext: string | undefined
  ): boolean {
    if (
      !permission.resourceContext ||
      permission.resourceContext !== resourceContext
    ) {
      return false;
    }
    const resources = permission.resources || [];
    for (const permissionResource of resources) {
      if (permissionResource === resource) {
        return true;
      }
    }
    return false;
  }

  static processOutputData(
    permissions: { [id: number]: IAMPermission<unknown> },
    outputData: object
  ): {
    outputDataToBeMutated: GenericObject;
  } {
    const mutatedOutputData = ld.cloneDeep(outputData);
    let outputDataToBeMutated: GenericObject = {};
    for (const apId in permissions) {
      const apData = permissions[apId];
      const { allowedOutputData, forbiddenOutputData } = apData;
      const innerMutatedOutputData = ld.cloneDeep(mutatedOutputData);
      const innerOutputDataToBeMutated = {
        ...IAMAuthorizationService.applyAllowedData(
          innerMutatedOutputData,
          allowedOutputData
        ),
        ...IAMAuthorizationService.applyForbiddenData(
          innerMutatedOutputData,
          forbiddenOutputData
        )
      };
      outputDataToBeMutated = ld.merge(
        outputDataToBeMutated,
        innerOutputDataToBeMutated
      );
    }
    return { outputDataToBeMutated };
  }

  static testValue(valueToTest: unknown, valueToTestAgainst: unknown): boolean {
    if (
      typeof valueToTestAgainst === 'string' &&
      valueToTestAgainst.charAt(0) === '/' &&
      valueToTestAgainst.charAt(valueToTestAgainst.length - 1) === '/'
    ) {
      const regex = new RegExp(
        valueToTestAgainst.substring(1, valueToTestAgainst.length - 1)
      );
      if (typeof valueToTest === 'undefined') {
        return false;
      }
      return regex.test(
        typeof valueToTest === 'string'
          ? valueToTest
          : JSON.stringify(valueToTest)
      );
    }
    if (
      typeof valueToTest === 'object' &&
      valueToTest !== null &&
      typeof valueToTestAgainst === 'object' &&
      valueToTestAgainst !== null
    ) {
      return JSON.stringify(valueToTest) === JSON.stringify(valueToTestAgainst);
    }
    const possibleValidValues =
      IAMAuthorizationService.getValuesForTesting(valueToTest);
    let hasMatch = false;
    for (const i in possibleValidValues) {
      if (possibleValidValues[i] === valueToTestAgainst) {
        hasMatch = true;
        break;
      }
    }
    return hasMatch;
  }
}
