# Logging in with Okta

Let users log in with Okta (OAuth2 + OpenID Connect, with PKCE), and have NodeC create the local user on their first login. The reference app's IAM domain (`apps/test/src/domain/iam`) and SSO API do this. For the flow itself, see [Authentication](../Security/authentication.md#oauth2-and-okta).

## 1. Create the Okta app

In Okta, create an OIDC **web application** with the authorization code grant and PKCE, and set its redirect URI to your app's callback route, e.g. `http://localhost:2080/users/auth/okta`.

## 2. Configure it

```typescript
// config.common.ts - domain.iam.authServiceSettings
okta: {
  oauth2: { codeChallengeMethod: 'S256', defaultScope: 'openid profile email groups offline_access', verifyTokensLocally: true },
  processExternalTokensOnVerify: true
}

// config.profile.<env>.ts - domain.iam.authServiceSettings
okta: {
  oauth2: {
    accessTokenAudiences: ['https://<your-org>.okta.com'],
    accessTokenGrantUrl: 'https://<your-org>.okta.com/oauth2/v1/token',
    authorizationUrl: 'https://<your-org>.okta.com/oauth2/v1/authorize',
    issuerUri: 'https://<your-org>.okta.com',
    redirectUri: 'http://localhost:2080/users/auth/okta',
    userInfoUrl: 'https://<your-org>.okta.com/oauth2/v1/userinfo'
  }
}
```

```bash
# env file
DOMAIN_IAM_OAUTH2_OKTA_CLIENT_ID=...
DOMAIN_IAM_OAUTH2_OKTA_CLIENT_SECRET=...
```

The two env variables need `envKeys` entries that map them to `authServiceSettings.okta.oauth2.clientId` / `clientSecret` - see `apps/test/src/app.module.ts`.

## 3. Add the auth service

```typescript
@Injectable()
export class DomainIAMAuthenticationOktaService extends IAMAuthenticationOktaService<UserFields, UserFields> {
  constructor() {
    super('okta');
  }

  // the fields a new local user is created with
  async getUserDataFromExternalTokenPayloads(data: PayloadsData): Promise<UserCreateData | null> {
    const userData = await super.getUserDataFromExternalTokenPayloads(data); // email, firstName, lastName
    return userData ? { ...userData, accountStatusId: 1, phoneNumber: data.userData?.data?.user?.phone_number } : null;
  }
}
```

`data.userData.data.user` holds the payload of the id token, in the same place as the user in the id tokens of NodeC apps. When `userInfoUrl` is configured, the reply of the provider's userinfo endpoint is merged into it, so fields such as `phone_number` are there too. The parent method returns `null` when the data has neither an `email` nor a `name`, and the login then fails.

Then pass it to the authentication manager under the key `okta` - the `:authType` of the login routes:

```typescript
super({ okta: authenticationOktaService, userLocal: authenticationUserLocalService }, configProvider, logger, moduleName, ...);
```

## 4. Open the routes

```typescript
// config.common.ts - api.sso
anonymousAccessRoutes: { '/users/auth/okta': [HttpMethod.GET, HttpMethod.PATCH, HttpMethod.POST] }
```

## 5. Log in

1. `POST /users/auth/okta` returns `{ nextStepsRequired: true, authorizationCodeRequestURL }`.
2. Open the URL in a browser and log in to Okta.
3. Okta redirects to `GET /users/auth/okta?code=...&state=...`, which returns `{ accessToken, idToken, refreshToken, user }`.

> [!WARNING]
> The `state` links the two steps, through the auth cache (`cacheAuth` in the reference app). The cache must be running, and its TTL must be longer than the time a user takes to log in.

## 6. Renewing Okta's tokens

The local tokens carry Okta's tokens, and they're renewed in the same request that finds them expired. The new tokens come back in the response's `Authorization` header.

- Okta returns a refresh token only for the `offline_access` scope, so keep it in `defaultScope`.
- With `processExternalTokensOnVerify: true`, every request also checks the Okta access token inside the local one. When it has expired, `IAMAuthenticationOktaService.refreshExternalAccessToken` sends a `refresh_token` grant to `accessTokenGrantUrl`, and the token manager signs new local tokens that carry Okta's renewed tokens.
- When the local access token expires first, the app signs new local tokens itself and keeps Okta's tokens.
- When Okta refuses the refresh token, the app deletes the stored access and refresh token of that session and answers 401, so the user has to log in again.

For the whole flow, step by step, see [Delegated API: Okta login and renewal](../Security/authentication.md#delegated-api-okta-login-and-renewal).

---

Previous: [Seeding data](./seeding-data.md) · Next: [Federated login](./federated-login.md)
