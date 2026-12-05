/* oxlint-disable eslint/require-await -- The interface methods are async, but this implementation has no async work. */
import * as crypto from 'node:crypto';

import {
  AppConfigDomainIAM,
  ConfigProviderService,
  LoggerService,
  base32Encode,
  getNested
} from '@node-c/core';

import { IAMMFAService } from '../mfa/iam.mfa.service.js';

import {
  IAMMFATOTPCompleteData,
  IAMMFATOTPCompleteOptions,
  IAMMFATOTPCompleteResult,
  IAMMFATOTPGenerateCodeData,
  IAMMFATOTPInitiateData,
  IAMMFATOTPInitiateOptions,
  IAMMFATOTPInitiateResult,
  IAMMFATOTPSettings,
  IAMMFATOTPUserFields,
  IAMMFATOTPVerifyCodeData
} from './iam.mfaTOTP.definitions.js';

/**
 * Time-based one-time passwords (RFC 6238), used as the MFA step of the userLocal authentication. The service only
 * reads the user data it receives as the context and returns the changes to it as userDataToUpdate - the
 * authentication manager saves them. The secrets are encrypted and the recovery codes are HMAC hashes.
 */
export class IAMMFATOTPService<
  Context extends IAMMFATOTPUserFields = IAMMFATOTPUserFields
> extends IAMMFAService<Context, Context> {
  protected static readonly COUNTER_LENGTH_IN_BYTES = 8;
  protected static readonly DECIMAL_BASE = 10;
  protected static readonly DYNAMIC_TRUNCATION_OFFSET_MASK = 0xf;
  protected static readonly DYNAMIC_TRUNCATION_VALUE_MASK = 0x7fffffff;
  protected static readonly ENCRYPTION_ALGORITHM = 'aes-256-gcm';
  protected static readonly ENCRYPTION_IV_LENGTH_IN_BYTES = 12;
  protected static readonly MILLISECONDS_IN_A_SECOND = 1000;
  protected static readonly OTPAUTH_URI_PREFIX = 'otpauth://totp/';
  protected static readonly RECOVERY_CODE_HASHING_ALGORITHM = 'sha256';
  protected static readonly RECOVERY_CODE_LENGTH_IN_BYTES = 8;
  protected static readonly SECRET_LENGTH_IN_BYTES = 20;

  protected settings: IAMMFATOTPSettings;
  userSecretFields = [
    'mfaTOTPLastUsedStep',
    'mfaTOTPRecoveryCodes',
    'mfaTOTPSecret'
  ];

  constructor(
    configProvider: ConfigProviderService,
    logger: LoggerService,
    moduleName: string
  ) {
    super(configProvider, logger, moduleName);
    this.settings = (
      configProvider.config.domain[moduleName] as AppConfigDomainIAM
    ).mfaServiceSettings!.totp!;
  }

  async complete(
    data: IAMMFATOTPCompleteData,
    options: IAMMFATOTPCompleteOptions<Context>
  ): Promise<IAMMFATOTPCompleteResult> {
    const { mfaCode, mfaRecoveryCode } = data;
    const { context } = options;
    const { mfaIsEnabled, mfaTOTPLastUsedStep, mfaTOTPSecret } = context;
    if (!mfaTOTPSecret) {
      return { valid: false };
    }
    if (!mfaIsEnabled) {
      return this.completeEnrollment(mfaTOTPSecret, mfaCode);
    }
    if (mfaRecoveryCode) {
      return this.completeWithRecoveryCode(context, mfaRecoveryCode);
    }
    if (!mfaCode) {
      return { valid: false };
    }
    const matchedStep = this.verifyCode({
      code: mfaCode,
      lastUsedStep: mfaTOTPLastUsedStep ?? -1,
      secret: this.decryptSecret(mfaTOTPSecret)
    });
    if (typeof matchedStep === 'undefined') {
      return { valid: false };
    }
    return {
      userDataToUpdate: { mfaTOTPLastUsedStep: matchedStep },
      valid: true
    };
  }

  // the code confirms that the authenticator app has the secret, so only then are the MFA and the recovery codes enabled
  protected completeEnrollment(
    encryptedSecret: string,
    code?: string
  ): IAMMFATOTPCompleteResult {
    if (!code) {
      return { valid: false };
    }
    const matchedStep = this.verifyCode({
      code,
      lastUsedStep: -1,
      secret: this.decryptSecret(encryptedSecret)
    });
    if (typeof matchedStep === 'undefined') {
      return { valid: false };
    }
    const { recoveryCodesCount } = this.settings;
    const recoveryCodes: string[] = [];
    const recoveryCodeHashes: string[] = [];
    for (let i = 0; i < recoveryCodesCount; i++) {
      const recoveryCode = base32Encode(
        crypto.randomBytes(IAMMFATOTPService.RECOVERY_CODE_LENGTH_IN_BYTES)
      );
      recoveryCodes.push(recoveryCode);
      recoveryCodeHashes.push(this.hashRecoveryCode(recoveryCode));
    }
    return {
      publicData: { recoveryCodes },
      userDataToUpdate: {
        mfaIsEnabled: true,
        mfaTOTPLastUsedStep: matchedStep,
        mfaTOTPRecoveryCodes: JSON.stringify(recoveryCodeHashes)
      },
      valid: true
    };
  }

  protected completeWithRecoveryCode(
    context: Context,
    recoveryCode: string
  ): IAMMFATOTPCompleteResult {
    const recoveryCodeHash = Buffer.from(
      this.hashRecoveryCode(recoveryCode),
      'hex'
    );
    const storedHashes: string[] = JSON.parse(
      context.mfaTOTPRecoveryCodes || '[]'
    );
    const remainingHashes: string[] = [];
    let valid = false;
    for (const storedHash of storedHashes) {
      if (
        crypto.timingSafeEqual(recoveryCodeHash, Buffer.from(storedHash, 'hex'))
      ) {
        valid = true;
        continue;
      }
      remainingHashes.push(storedHash);
    }
    if (!valid) {
      return { valid: false };
    }
    return {
      userDataToUpdate: {
        mfaTOTPRecoveryCodes: JSON.stringify(remainingHashes)
      },
      valid: true
    };
  }

  protected decryptSecret(encryptedSecret: string): Buffer {
    const [iv, authTag, ciphertext] = encryptedSecret.split('.');
    const decipher = crypto.createDecipheriv(
      IAMMFATOTPService.ENCRYPTION_ALGORITHM,
      Buffer.from(this.settings.secretEncryptionKey, 'hex'),
      Buffer.from(iv, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(authTag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final()
    ]);
  }

  protected encryptSecret(secret: Buffer): string {
    const iv = crypto.randomBytes(
      IAMMFATOTPService.ENCRYPTION_IV_LENGTH_IN_BYTES
    );
    const cipher = crypto.createCipheriv(
      IAMMFATOTPService.ENCRYPTION_ALGORITHM,
      Buffer.from(this.settings.secretEncryptionKey, 'hex'),
      iv
    );
    const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()]);
    return [
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url')
    ].join('.');
  }

  static generateCode(data: IAMMFATOTPGenerateCodeData): string {
    const { algorithm, digits, secret, step } = data;
    const counter = Buffer.alloc(IAMMFATOTPService.COUNTER_LENGTH_IN_BYTES);
    counter.writeBigUInt64BE(BigInt(step));
    const hmac = crypto.createHmac(algorithm, secret).update(counter).digest();
    const offset =
      hmac[hmac.length - 1] & IAMMFATOTPService.DYNAMIC_TRUNCATION_OFFSET_MASK;
    const value =
      hmac.readUInt32BE(offset) &
      IAMMFATOTPService.DYNAMIC_TRUNCATION_VALUE_MASK;
    return `${value % IAMMFATOTPService.DECIMAL_BASE ** digits}`.padStart(
      digits,
      '0'
    );
  }

  protected hashRecoveryCode(recoveryCode: string): string {
    return crypto
      .createHmac(
        IAMMFATOTPService.RECOVERY_CODE_HASHING_ALGORITHM,
        this.settings.recoveryCodeHashingSecret
      )
      .update(recoveryCode.toUpperCase())
      .digest('hex');
  }

  async initiate(
    _data: IAMMFATOTPInitiateData,
    options: IAMMFATOTPInitiateOptions<Context>
  ): Promise<IAMMFATOTPInitiateResult> {
    const { context } = options;
    if (context.mfaIsEnabled && context.mfaTOTPSecret) {
      return { valid: true };
    }
    return this.startEnrollment(context);
  }

  protected startEnrollment(context: Context): IAMMFATOTPInitiateResult {
    const { accountNameField, algorithm, digits, issuer, periodInSeconds } =
      this.settings;
    const secret = crypto.randomBytes(IAMMFATOTPService.SECRET_LENGTH_IN_BYTES);
    const encodedSecret = base32Encode(secret);
    const accountName = String(
      getNested(context, accountNameField).unifiedValue
    );
    const otpauthUriQuery = new URLSearchParams({
      algorithm: algorithm.toUpperCase(),
      digits: `${digits}`,
      issuer,
      period: `${periodInSeconds}`,
      secret: encodedSecret
    });
    return {
      publicData: {
        otpauthUri: `${IAMMFATOTPService.OTPAUTH_URI_PREFIX}${encodeURIComponent(`${issuer}:${accountName}`)}?${otpauthUriQuery.toString()}`,
        secret: encodedSecret
      },
      userDataToUpdate: { mfaTOTPSecret: this.encryptSecret(secret) },
      valid: true
    };
  }

  // the matched step must be newer than the last used one, so that a code can't be used twice
  protected verifyCode(data: IAMMFATOTPVerifyCodeData): number | undefined {
    const { code, lastUsedStep, secret } = data;
    const { algorithm, digits, periodInSeconds, window } = this.settings;
    const codeBuffer = Buffer.from(code);
    if (codeBuffer.length !== digits) {
      return undefined;
    }
    const currentStep = Math.floor(
      Date.now() / IAMMFATOTPService.MILLISECONDS_IN_A_SECOND / periodInSeconds
    );
    const firstStep = currentStep - window;
    const lastStep = currentStep + window;
    let matchedStep: number | undefined;
    for (let step = firstStep; step <= lastStep; step++) {
      if (step <= lastUsedStep) {
        continue;
      }
      const expectedCode = Buffer.from(
        IAMMFATOTPService.generateCode({ algorithm, digits, secret, step })
      );
      if (crypto.timingSafeEqual(codeBuffer, expectedCode)) {
        matchedStep = step;
      }
    }
    return matchedStep;
  }
}
