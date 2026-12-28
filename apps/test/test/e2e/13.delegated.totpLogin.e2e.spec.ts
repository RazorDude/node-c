/* oxlint-disable eslint/no-magic-numbers -- Test file. */
import { HttpStatus } from '@nestjs/common';

import { type GenericObject, HttpMethod, base32Encode } from '@node-c/core';

import { describe, expect, it } from 'vitest';

import {
  BASE_URL_AUTH_MOCK,
  BASE_URL_COURSE_PLATFORM_DELEGATED,
  BASE_URL_COURSE_PLATFORM_FEDERATED,
  BASE_URL_COURSE_PLATFORM_STANDALONE,
  BASE_URL_SSO,
  authorizeWithAuthMock,
  completeUserLocalLogin,
  connectToCacheAuth,
  decodeTokenPayload,
  enrollWithAuthMock,
  findUserByEmail,
  getTOTPCode,
  initiateTOTPLogin,
  loginUser,
  requestCourses,
  waitForFreshTOTPStep
} from './common/e2e.common.js';

// the seeds and codes from RFC 6238's appendix B (8 digits, 30 second steps)
const RFC_6238_ACCOUNTS = [
  {
    accountName: 'sha1@rfc6238.test',
    algorithm: 'SHA1',
    codes: [
      { code: '94287082', timeInSeconds: 59 },
      { code: '07081804', timeInSeconds: 1111111109 },
      { code: '65353130', timeInSeconds: 20000000000 }
    ],
    seed: '12345678901234567890'
  },
  {
    accountName: 'sha256@rfc6238.test',
    algorithm: 'SHA256',
    codes: [
      { code: '46119246', timeInSeconds: 59 },
      { code: '68084774', timeInSeconds: 1111111109 },
      { code: '77737706', timeInSeconds: 20000000000 }
    ],
    seed: '12345678901234567890123456789012'
  },
  {
    accountName: 'sha512@rfc6238.test',
    algorithm: 'SHA512',
    codes: [
      { code: '90693936', timeInSeconds: 59 },
      { code: '25091201', timeInSeconds: 1111111109 },
      { code: '47863826', timeInSeconds: 20000000000 }
    ],
    seed: '1234567890123456789012345678901234567890123456789012345678901234'
  }
];
const STANDALONE_TOTP_USER_EMAIL = 'user1@node-c.com';
const STANDALONE_TOTP_USER_PASSWORD = 'User1Password';
const TOTP_USER_EMAIL = 'user0@node-c.com';
const TOTP_USER_PASSWORD = 'User0Password';

async function startTOTPEnrollment(): Promise<
  GenericObject & { mfaPublicData: { otpauthUri: string; secret: string } }
> {
  const response = await initiateTOTPLogin(TOTP_USER_EMAIL, TOTP_USER_PASSWORD);
  expect(response.status).toEqual(HttpStatus.CREATED);
  const responseBody = await response.json();
  const enrollResponse = await enrollWithAuthMock(
    responseBody.mfaPublicData.otpauthUri
  );
  expect(enrollResponse.status).toEqual(HttpStatus.CREATED);
  return responseBody;
}

describe('TOTP MFA - enrollment, login, recovery codes and the auth mock authenticator', () => {
  let recoveryCodes: string[];
  it("should generate the codes of RFC 6238's test vectors with the IAM domain's code generation", async () => {
    for (const account of RFC_6238_ACCOUNTS) {
      const secret = base32Encode(Buffer.from(account.seed));
      const enrollResponse = await enrollWithAuthMock(
        `otpauth://totp/rfc6238:${account.accountName}?secret=${secret}&algorithm=${account.algorithm}&digits=8&period=30`
      );
      expect(enrollResponse.status).toEqual(HttpStatus.CREATED);
      expect(await enrollResponse.json()).toEqual({
        accountName: account.accountName
      });
      const { codes } = account;
      for (const item of codes) {
        const { code, timeInSeconds } = item;
        expect(
          await getTOTPCode(account.accountName, { timeInSeconds })
        ).toEqual(code);
      }
    }
  });
  it('should use SHA1, 6 digits and 30 second steps for an otpauth URI without these parameters', async () => {
    const secret = base32Encode(Buffer.from(RFC_6238_ACCOUNTS[0].seed));
    const enrollResponse = await enrollWithAuthMock(
      `otpauth://totp/defaults%40rfc6238.test?secret=${secret.toLowerCase()}`
    );
    expect(enrollResponse.status).toEqual(HttpStatus.CREATED);
    expect(
      await getTOTPCode('defaults@rfc6238.test', { timeInSeconds: 59 })
    ).toEqual('287082');
    expect(
      await getTOTPCode('defaults@rfc6238.test', {
        offsetSteps: 1,
        timeInSeconds: 29
      })
    ).toEqual('287082');
  });
  it('should reject invalid otpauth URIs and unknown accounts at the auth mock', async () => {
    const invalidUris = [
      { error: 'Invalid otpauth URI.', otpauthUri: 'not a URI' },
      {
        error: 'Not a TOTP otpauth URI.',
        otpauthUri: 'https://example.com/test?secret=AAAA'
      },
      {
        error: 'Not a TOTP otpauth URI.',
        otpauthUri: 'otpauth://hotp/test?secret=AAAA'
      },
      {
        error: 'Missing secret in the otpauth URI.',
        otpauthUri: 'otpauth://totp/test'
      },
      {
        error: 'Invalid base32 character "1".',
        otpauthUri: 'otpauth://totp/test?secret=AAA1'
      },
      {
        error: 'Unsupported algorithm "MD5".',
        otpauthUri: 'otpauth://totp/test?secret=AAAA&algorithm=MD5'
      }
    ];
    for (const item of invalidUris) {
      const { error, otpauthUri } = item;
      const response = await enrollWithAuthMock(otpauthUri);
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      expect((await response.json()).error).toEqual(error);
    }
    const codeResponse = await fetch(`${BASE_URL_AUTH_MOCK}/totp/codes`, {
      body: JSON.stringify({ accountName: 'unknown@node-c.com' }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(codeResponse.status).toEqual(HttpStatus.NOT_FOUND);
  });
  it('should start a TOTP enrollment when user 0 initiates a TOTP login, and return an otpauth URI with the configured settings', async () => {
    const responseBody = await startTOTPEnrollment();
    expect(responseBody.nextStepsRequired).toEqual(true);
    expect(responseBody).not.toHaveProperty('accessToken');
    const { otpauthUri: otpauthUriValue, secret } = responseBody.mfaPublicData;
    // the checks below follow the Key URI Format that authenticator apps read: a base32 secret without padding, an
    // "issuer:accountName" label with an url-encoded colon, an issuer parameter that matches the label's prefix, and
    // the algorithm, digits and period parameters in the values that apps support
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(otpauthUriValue).toMatch(
      /^otpauth:\/\/totp\/node-c%3Auser0%40node-c\.com\?/
    );
    const otpauthUri = new URL(otpauthUriValue);
    expect(otpauthUri.protocol).toEqual('otpauth:');
    expect(otpauthUri.host).toEqual('totp');
    expect(decodeURIComponent(otpauthUri.pathname)).toEqual(
      `/node-c:${TOTP_USER_EMAIL}`
    );
    expect(
      decodeURIComponent(otpauthUri.pathname).slice(1).split(':')[0]
    ).toEqual(otpauthUri.searchParams.get('issuer'));
    expect(Object.fromEntries(otpauthUri.searchParams)).toEqual({
      algorithm: 'SHA1',
      digits: '6',
      issuer: 'node-c',
      period: '30',
      secret
    });
  });
  it('should keep the password-only login of user 0 working while the TOTP enrollment is not confirmed', async () => {
    expect(await loginUser(TOTP_USER_EMAIL, TOTP_USER_PASSWORD)).toEqual(
      expect.any(String)
    );
  });
  it('should fail to confirm the TOTP enrollment with a code of the wrong length or from outside of the allowed time window', async () => {
    const codes = ['123', undefined];
    for (const code of codes) {
      await startTOTPEnrollment();
      const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
        mfaCode:
          code || (await getTOTPCode(TOTP_USER_EMAIL, { offsetSteps: 5 })),
        mfaType: 'totp'
      });
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      expect((await response.json()).error).toEqual('Authentication failed.');
    }
  });
  it('should fail to confirm the TOTP enrollment with a recovery code', async () => {
    await startTOTPEnrollment();
    const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
      mfaRecoveryCode: 'AAAAAAAAAAAAA',
      mfaType: 'totp'
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect((await response.json()).error).toEqual('Authentication failed.');
  });
  it('should confirm the TOTP enrollment with a current code in the completion step, log user 0 in and return the recovery codes', async () => {
    await startTOTPEnrollment();
    await waitForFreshTOTPStep();
    const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
      mfaCode: await getTOTPCode(TOTP_USER_EMAIL),
      mfaType: 'totp'
    });
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody.user.mfaIsEnabled).toEqual(true);
    expect(JSON.stringify(responseBody.user)).not.toContain('mfaTOTP');
    const { recoveryCodes: returnedRecoveryCodes } = responseBody.mfaPublicData;
    expect(returnedRecoveryCodes).toHaveLength(8);
    for (const recoveryCode of returnedRecoveryCodes) {
      expect(recoveryCode).toMatch(/^[A-Z2-7]{13}$/);
    }
    recoveryCodes = returnedRecoveryCodes;
  }, 15000);
  it('should not return an otpauth URI when user 0 initiates a TOTP login after the enrollment is confirmed', async () => {
    const response = await initiateTOTPLogin(
      TOTP_USER_EMAIL,
      TOTP_USER_PASSWORD
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody.nextStepsRequired).toEqual(true);
    expect(responseBody.mfaPublicData).toBeUndefined();
    // the initiation step's cache entry is used up by a completion attempt
    await completeUserLocalLogin(TOTP_USER_EMAIL, {});
  });
  it('should fail to log user 0 in with only the password, since the user has MFA enabled', async () => {
    const response = await fetch(`${BASE_URL_SSO}/users/auth/userLocal`, {
      body: JSON.stringify({
        auth: { password: TOTP_USER_PASSWORD },
        filters: { email: TOTP_USER_EMAIL }
      }),
      headers: { 'content-type': 'application/json' },
      method: HttpMethod.POST
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to complete a TOTP login with a valid code, when the initiation step with the password was not done', async () => {
    const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
      mfaCode: await getTOTPCode(TOTP_USER_EMAIL, { offsetSteps: 1 }),
      mfaType: 'totp'
    });
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to initiate a TOTP login with a wrong password', async () => {
    const response = await initiateTOTPLogin(TOTP_USER_EMAIL, 'WrongPassword');
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    expect((await response.json()).error).toEqual('Authentication failed.');
  });
  it('should initiate a TOTP login with the password and require the completion step, without issuing tokens', async () => {
    const response = await initiateTOTPLogin(
      TOTP_USER_EMAIL,
      TOTP_USER_PASSWORD
    );
    expect(response.status).toEqual(HttpStatus.CREATED);
    const responseBody = await response.json();
    expect(responseBody.nextStepsRequired).toEqual(true);
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should fail to complete a TOTP login without an MFA type, with an MFA type without a service, without a code, or with a code from outside of the allowed time window', async () => {
    const completeAuthData = [
      {},
      { mfaCode: '123456', mfaType: 'local' },
      { mfaType: 'totp' },
      {
        mfaCode: await getTOTPCode(TOTP_USER_EMAIL, { offsetSteps: 5 }),
        mfaType: 'totp'
      }
    ];
    for (const auth of completeAuthData) {
      // the initiation step's cache entry is used up by each completion attempt
      const initiateResponse = await initiateTOTPLogin(
        TOTP_USER_EMAIL,
        TOTP_USER_PASSWORD
      );
      expect(initiateResponse.status).toEqual(HttpStatus.CREATED);
      const response = await completeUserLocalLogin(TOTP_USER_EMAIL, auth);
      expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
      expect((await response.json()).error).toEqual('Authentication failed.');
    }
  });
  it('should log user 0 in with a TOTP code once, and reject the same code, older codes and codes outside of the time window', async () => {
    await waitForFreshTOTPStep();
    const nextStepCode = await getTOTPCode(TOTP_USER_EMAIL, { offsetSteps: 1 });
    expect(
      (await initiateTOTPLogin(TOTP_USER_EMAIL, TOTP_USER_PASSWORD)).status
    ).toEqual(HttpStatus.CREATED);
    const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
      mfaCode: nextStepCode,
      mfaType: 'totp'
    });
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody.user.email).toEqual(TOTP_USER_EMAIL);
    expect(JSON.stringify(responseBody.user)).not.toContain('mfaTOTP');
    expect(
      JSON.stringify(decodeTokenPayload(responseBody.idToken))
    ).not.toContain('mfaTOTP');
    const coursesResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_DELEGATED,
      responseBody.accessToken,
      ''
    );
    expect(coursesResponse.status).toEqual(HttpStatus.OK);
    const rejectedCodes = [
      nextStepCode,
      await getTOTPCode(TOTP_USER_EMAIL),
      await getTOTPCode(TOTP_USER_EMAIL, { offsetSteps: 2 }),
      await getTOTPCode(TOTP_USER_EMAIL, { offsetSteps: -2 })
    ];
    for (const code of rejectedCodes) {
      expect(
        (await initiateTOTPLogin(TOTP_USER_EMAIL, TOTP_USER_PASSWORD)).status
      ).toEqual(HttpStatus.CREATED);
      const rejectedResponse = await completeUserLocalLogin(TOTP_USER_EMAIL, {
        mfaCode: code,
        mfaType: 'totp'
      });
      expect(rejectedResponse.status).toEqual(HttpStatus.BAD_REQUEST);
    }
  }, 15000);
  it('should log user 0 in with a recovery code once, and reject it when it is used again', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 2; i++) {
      expect(
        (await initiateTOTPLogin(TOTP_USER_EMAIL, TOTP_USER_PASSWORD)).status
      ).toEqual(HttpStatus.CREATED);
      const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
        mfaRecoveryCode: recoveryCodes[0].toLowerCase(),
        mfaType: 'totp'
      });
      statuses.push(response.status);
    }
    expect(statuses).toEqual([HttpStatus.OK, HttpStatus.BAD_REQUEST]);
  });
  it('should reject a TOTP login whose stored step data has no secret or no recovery codes, and accept one without the last used step', async () => {
    const adminAccessToken = await loginUser(
      'admin@node-c.com',
      'AdminPassword'
    );
    const { id: userId } = await findUserByEmail(
      adminAccessToken,
      TOTP_USER_EMAIL
    );
    const storeKey = `store-cache-auth:userStepDataItem:${userId}`;
    await waitForFreshTOTPStep();
    const mfaCode = await getTOTPCode(TOTP_USER_EMAIL);
    const stepDataCases = [
      {
        auth: { mfaCode },
        expectedStatus: HttpStatus.BAD_REQUEST,
        fieldName: 'mfaTOTPSecret'
      },
      {
        auth: { mfaRecoveryCode: recoveryCodes[1] },
        expectedStatus: HttpStatus.BAD_REQUEST,
        fieldName: 'mfaTOTPRecoveryCodes'
      },
      {
        auth: { mfaCode },
        expectedStatus: HttpStatus.OK,
        fieldName: 'mfaTOTPLastUsedStep'
      }
    ];
    const client = await connectToCacheAuth();
    for (const stepDataCase of stepDataCases) {
      const { auth, expectedStatus, fieldName } = stepDataCase;
      expect(
        (await initiateTOTPLogin(TOTP_USER_EMAIL, TOTP_USER_PASSWORD)).status
      ).toEqual(HttpStatus.CREATED);
      const stepData = JSON.parse(String(await client.get(storeKey)));
      // the cached context is merged over the user from the DB, so only a null replaces the user's value
      stepData.options.context[fieldName] = null;
      await client.set(storeKey, JSON.stringify(stepData), 'KEEPTTL');
      const response = await completeUserLocalLogin(TOTP_USER_EMAIL, {
        ...auth,
        mfaType: 'totp'
      });
      expect(response.status).toEqual(expectedStatus);
    }
    await client.quit();
  }, 15000);
  it('should log user 0 in with Okta and with the generic OAuth2 login without TOTP, since MFA is only part of the userLocal login', async () => {
    const authTypes = ['okta', 'oauth2'];
    for (const authType of authTypes) {
      const callbackUrl = await authorizeWithAuthMock(
        TOTP_USER_EMAIL,
        authType
      );
      const response = await fetch(callbackUrl);
      expect(response.status).toEqual(HttpStatus.OK);
      const responseBody = await response.json();
      expect(responseBody).toHaveProperty('accessToken');
    }
  });
  it('should start and confirm a TOTP enrollment of user 1 in the standalone API, which manages its users separately', async () => {
    const initiateResponse = await initiateTOTPLogin(
      STANDALONE_TOTP_USER_EMAIL,
      STANDALONE_TOTP_USER_PASSWORD,
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    expect(initiateResponse.status).toEqual(HttpStatus.CREATED);
    const initiateResponseBody = await initiateResponse.json();
    expect(initiateResponseBody.nextStepsRequired).toEqual(true);
    const enrollResponse = await enrollWithAuthMock(
      initiateResponseBody.mfaPublicData.otpauthUri
    );
    expect(enrollResponse.status).toEqual(HttpStatus.CREATED);
    await waitForFreshTOTPStep();
    const response = await completeUserLocalLogin(
      STANDALONE_TOTP_USER_EMAIL,
      {
        mfaCode: await getTOTPCode(STANDALONE_TOTP_USER_EMAIL),
        mfaType: 'totp'
      },
      BASE_URL_COURSE_PLATFORM_STANDALONE
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    expect(responseBody.mfaPublicData.recoveryCodes).toHaveLength(8);
  }, 15000);
  it('should fail to log user 1 in to the standalone API with only the password after the TOTP enrollment', async () => {
    const response = await fetch(
      `${BASE_URL_COURSE_PLATFORM_STANDALONE}/users/auth/userLocal`,
      {
        body: JSON.stringify({
          auth: { password: STANDALONE_TOTP_USER_PASSWORD },
          filters: { email: STANDALONE_TOTP_USER_EMAIL }
        }),
        headers: { 'content-type': 'application/json' },
        method: HttpMethod.POST
      }
    );
    expect(response.status).toEqual(HttpStatus.BAD_REQUEST);
    const responseBody = await response.json();
    expect(responseBody.error).toEqual('Authentication failed.');
    expect(responseBody).not.toHaveProperty('accessToken');
  });
  it('should log user 1 in to the standalone API with a TOTP code once, and reject the same code again', async () => {
    // the enrollment used the code of the current time step, so the login needs the code of the next one
    const code = await getTOTPCode(STANDALONE_TOTP_USER_EMAIL, {
      offsetSteps: 1
    });
    const statuses: number[] = [];
    for (let i = 0; i < 2; i++) {
      expect(
        (
          await initiateTOTPLogin(
            STANDALONE_TOTP_USER_EMAIL,
            STANDALONE_TOTP_USER_PASSWORD,
            BASE_URL_COURSE_PLATFORM_STANDALONE
          )
        ).status
      ).toEqual(HttpStatus.CREATED);
      const response = await completeUserLocalLogin(
        STANDALONE_TOTP_USER_EMAIL,
        { mfaCode: code, mfaType: 'totp' },
        BASE_URL_COURSE_PLATFORM_STANDALONE
      );
      statuses.push(response.status);
    }
    expect(statuses).toEqual([HttpStatus.OK, HttpStatus.BAD_REQUEST]);
  });
  it('should log user 0 in to the federated API with TOTP, through the SSO app as the provider', async () => {
    const initiateResponse = await initiateTOTPLogin(
      TOTP_USER_EMAIL,
      TOTP_USER_PASSWORD,
      BASE_URL_COURSE_PLATFORM_FEDERATED
    );
    expect(initiateResponse.status).toEqual(HttpStatus.CREATED);
    const initiateResponseBody = await initiateResponse.json();
    expect(initiateResponseBody.nextStepsRequired).toEqual(true);
    expect(initiateResponseBody).not.toHaveProperty('accessToken');
    const response = await completeUserLocalLogin(
      TOTP_USER_EMAIL,
      { mfaRecoveryCode: recoveryCodes[1], mfaType: 'totp' },
      BASE_URL_COURSE_PLATFORM_FEDERATED
    );
    expect(response.status).toEqual(HttpStatus.OK);
    const responseBody = await response.json();
    expect(responseBody).toHaveProperty('accessToken');
    const coursesResponse = await requestCourses(
      BASE_URL_COURSE_PLATFORM_FEDERATED,
      responseBody.accessToken,
      ''
    );
    expect(coursesResponse.status).toEqual(HttpStatus.OK);
  });
});
