import { HttpStatus, Injectable } from '@nestjs/common';

import {
  AppConfigDomainIAMMFATOTPAlgorithm,
  ApplicationError,
  DataSaveOnConflict,
  base32Decode,
  base32Encode
} from '@node-c/core';
import { IAMMFATOTPService } from '@node-c/domain-iam';

import { Constants } from '../../../../common/definitions/common.constants.js';
import { DataCacheAuthMockTOTPEnrollmentsEntityService } from '../../../../data/cacheAuthMock/entities/totpEnrollments/totpEnrollments.service.js';

import {
  DomainAuthMockTOTPEnrollData,
  DomainAuthMockTOTPEnrollResult,
  DomainAuthMockTOTPGetCodeData,
  DomainAuthMockTOTPGetCodeResult
} from './totp.definitions.js';

/*
 * A mock of an authenticator app, for the e2e tests. It keeps the secrets of the enrolled otpauth URIs in the cache and
 * returns their codes. The codes are generated with the same method that the IAM domain verifies them with, which is
 * checked separately against the RFC 6238 test vectors.
 */
@Injectable()
export class DomainAuthMockTOTPService {
  protected static readonly DEFAULT_DIGITS = 6;
  protected static readonly DEFAULT_PERIOD_IN_SECONDS = 30;
  protected static readonly OTPAUTH_PROTOCOL = 'otpauth:';
  protected static readonly OTPAUTH_TYPE = 'totp';

  // the otpauth URIs' algorithm names, mapped to the node:crypto ones
  protected algorithms: Record<string, AppConfigDomainIAMMFATOTPAlgorithm> = {
    SHA1: AppConfigDomainIAMMFATOTPAlgorithm.SHA1,
    SHA256: AppConfigDomainIAMMFATOTPAlgorithm.SHA256,
    SHA512: AppConfigDomainIAMMFATOTPAlgorithm.SHA512
  };

  constructor(
    protected dataTOTPEnrollmentsService: DataCacheAuthMockTOTPEnrollmentsEntityService
  ) {}

  async enroll(
    data: DomainAuthMockTOTPEnrollData
  ): Promise<DomainAuthMockTOTPEnrollResult> {
    const { algorithms } = this;
    const { otpauthUri } = data;
    if (!URL.canParse(otpauthUri)) {
      throw new ApplicationError('Invalid otpauth URI.');
    }
    const url = new URL(otpauthUri);
    if (
      url.protocol !== DomainAuthMockTOTPService.OTPAUTH_PROTOCOL ||
      url.host !== DomainAuthMockTOTPService.OTPAUTH_TYPE
    ) {
      throw new ApplicationError('Not a TOTP otpauth URI.');
    }
    const secret = url.searchParams.get('secret');
    if (!secret) {
      throw new ApplicationError('Missing secret in the otpauth URI.');
    }
    // the label is "issuer:accountName" or just "accountName"
    const labelParts = decodeURIComponent(url.pathname.slice(1)).split(':');
    const accountName = labelParts[labelParts.length - 1];
    const algorithmName = url.searchParams.get('algorithm');
    const digits = url.searchParams.get('digits');
    const period = url.searchParams.get('period');
    let algorithm = AppConfigDomainIAMMFATOTPAlgorithm.SHA1;
    if (algorithmName) {
      if (!Object.hasOwn(algorithms, algorithmName)) {
        throw new ApplicationError(`Unsupported algorithm "${algorithmName}".`);
      }
      algorithm = algorithms[algorithmName];
    }
    await this.dataTOTPEnrollmentsService.create(
      {
        accountName,
        algorithm,
        digits: digits
          ? Number(digits)
          : DomainAuthMockTOTPService.DEFAULT_DIGITS,
        periodInSeconds: period
          ? Number(period)
          : DomainAuthMockTOTPService.DEFAULT_PERIOD_IN_SECONDS,
        secret: base32Encode(base32Decode(secret))
      },
      { onConflict: DataSaveOnConflict.Update }
    );
    return { accountName };
  }

  async getCode(
    data: DomainAuthMockTOTPGetCodeData
  ): Promise<DomainAuthMockTOTPGetCodeResult> {
    const { accountName, offsetSteps, timeInSeconds } = data;
    const enrollment = await this.dataTOTPEnrollmentsService.findOne({
      filters: { accountName }
    });
    if (!enrollment) {
      throw new ApplicationError(`No enrollment for "${accountName}".`, {
        errorCode: HttpStatus.NOT_FOUND
      });
    }
    const { algorithm, digits, periodInSeconds, secret } = enrollment;
    const actualTimeInSeconds =
      timeInSeconds ?? Date.now() / Constants.MILLISECONDS_IN_A_SECOND;
    const step =
      Math.floor(actualTimeInSeconds / periodInSeconds) + (offsetSteps ?? 0);
    return {
      code: IAMMFATOTPService.generateCode({
        algorithm,
        digits,
        secret: base32Decode(secret),
        step
      })
    };
  }
}
