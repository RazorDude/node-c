import { HttpStatus, Injectable } from '@nestjs/common';

import {
  AppConfigDomainIAMMFATOTPAlgorithm,
  ApplicationError,
  base32Decode
} from '@node-c/core';
import { IAMMFATOTPService } from '@node-c/domain-iam';

import {
  DomainAuthMockTOTPEnrollData,
  DomainAuthMockTOTPEnrollResult,
  DomainAuthMockTOTPEnrollment,
  DomainAuthMockTOTPGetCodeData,
  DomainAuthMockTOTPGetCodeResult
} from './totp.definitions.js';

/*
 * A mock of an authenticator app, for the e2e tests. It keeps the secrets of the enrolled otpauth URIs in memory and
 * returns their codes. The codes are generated with the same method that the IAM domain verifies them with, which is
 * checked separately against the RFC 6238 test vectors.
 */
@Injectable()
export class DomainAuthMockTOTPService {
  protected static readonly DEFAULT_DIGITS = 6;
  protected static readonly DEFAULT_PERIOD_IN_SECONDS = 30;
  protected static readonly MILLISECONDS_IN_A_SECOND = 1000;
  protected static readonly OTPAUTH_PROTOCOL = 'otpauth:';
  protected static readonly OTPAUTH_TYPE = 'totp';

  // the otpauth URIs' algorithm names, mapped to the node:crypto ones
  protected algorithms: Record<string, AppConfigDomainIAMMFATOTPAlgorithm> = {
    SHA1: AppConfigDomainIAMMFATOTPAlgorithm.SHA1,
    SHA256: AppConfigDomainIAMMFATOTPAlgorithm.SHA256,
    SHA512: AppConfigDomainIAMMFATOTPAlgorithm.SHA512
  };
  // the keys are the account names from the otpauth URIs' labels
  protected enrollments = new Map<string, DomainAuthMockTOTPEnrollment>();

  enroll(data: DomainAuthMockTOTPEnrollData): DomainAuthMockTOTPEnrollResult {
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
    const algorithm = url.searchParams.get('algorithm');
    const digits = url.searchParams.get('digits');
    const period = url.searchParams.get('period');
    this.enrollments.set(accountName, {
      algorithm: algorithm
        ? this.getAlgorithm(algorithm)
        : AppConfigDomainIAMMFATOTPAlgorithm.SHA1,
      digits: digits
        ? Number(digits)
        : DomainAuthMockTOTPService.DEFAULT_DIGITS,
      periodInSeconds: period
        ? Number(period)
        : DomainAuthMockTOTPService.DEFAULT_PERIOD_IN_SECONDS,
      secret: base32Decode(secret)
    });
    return { accountName };
  }

  protected getAlgorithm(
    algorithm: string
  ): AppConfigDomainIAMMFATOTPAlgorithm {
    const { algorithms } = this;
    if (!Object.hasOwn(algorithms, algorithm)) {
      throw new ApplicationError(`Unsupported algorithm "${algorithm}".`);
    }
    return algorithms[algorithm];
  }

  getCode(
    data: DomainAuthMockTOTPGetCodeData
  ): DomainAuthMockTOTPGetCodeResult {
    const { accountName, offsetSteps, timeInSeconds } = data;
    const enrollment = this.enrollments.get(accountName);
    if (!enrollment) {
      throw new ApplicationError(`No enrollment for "${accountName}".`, {
        errorCode: HttpStatus.NOT_FOUND
      });
    }
    const { algorithm, digits, periodInSeconds, secret } = enrollment;
    const actualTimeInSeconds =
      timeInSeconds ??
      Date.now() / DomainAuthMockTOTPService.MILLISECONDS_IN_A_SECOND;
    const step =
      Math.floor(actualTimeInSeconds / periodInSeconds) + (offsetSteps ?? 0);
    return {
      code: IAMMFATOTPService.generateCode({ algorithm, digits, secret, step })
    };
  }
}
