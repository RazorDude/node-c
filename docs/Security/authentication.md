# Authentication

Authentication answers "who is making this request?". NodeC ships the whole flow: logging in with a password, an OAuth2 provider such as Okta, or another NodeC app; issuing and renewing JWTs; and checking the token on every request. Apps whose routes are all public don't need any of it (see [HTTP API module](../Fundamentals/http-module.md#defining-an-api-module)).

Authentication lives in `@node-c/domain-iam` (logging in, issuing and verifying tokens) and `@node-c/api-http` (the authorization middleware that runs on every request). Authorization - what a logged-in user may do - is covered in [Access Control](./access-control.md).

## Building blocks

| Service | Package | Role |
|---|---|---|
| `IAMAuthenticationManagerService` | domain-iam | Runs a login: picks the auth service by type (user & password, oauth2, etc.), runs its steps, finds the user and issues the tokens. |
| `IAMAuthenticationUserLocalService` | domain-iam | Email + password login. Supports pluggin in an MFA service. |
| `IAMMFAService` | domain-iam | Abstract base class for MFA services, which implement `complete` and `initiate` |
| `IAMMFATOTPService` | domain-iam | Time-based one-time passwords (RFC 6238) as an MFA service, with enrollment, replay protection and recovery codes |
| `IAMAuthenticationOAuth2Service` | domain-iam | OAuth2 login with an external provider |
| `IAMAuthenticationOktaService` | domain-iam-okta | OAuth2 OIDC flow with Okta |
| `IAMAuthenticationPassthroughService` | domain-iam | Lets another app log users in through this one, as a provider. The app implementing this service simply generates session tokens. |
| `IAMAuthentication*Consumer` services | domain-iam | These services are used by your application to log through another NodeC app's corresponding authentication services (i.e. user & password). |
| `IAMTokenManagerService` | domain-iam | Signs, stores, verifies and renews the JWTs |
| `IAMUsersService` | domain-iam | Abstract users domain entity service. Subclasses implement its `getUserWithPermissionsData` method. |
| `IAMAuthorizationService` | domain-iam | Performs token verification (`authorizeBearer`, `authorizeApiKey`) and static input & output data checking (via the static `checkAccess` method). |
| `APIAuthorizationService` | api-common | Checks the bearer tokens with `IAMAuthorizationService.authorizeBearer`, loads the user with the module's `IAMAuthenticationManagerService.getAuthorizedUser`, and returns the user, the renewed tokens and the type of any error. The HTTP authorization middleware uses it, and the HTTP API module provides it. |
| `HTTPAuthorizationMiddleware` | api-http | Wrapper for the authorization service in the HTTP API. Used on every request. |

## Logging in

Let's take the reference test app as an example. The SSO API's users controller (`apps/test/src/api/sso/controllers/users/users.controller.ts`) exposes the following routes:

| Request | Step |
|---|---|
| `POST /users/auth/:authType` | initiate method |
| `PATCH /users/auth/:authType` | complete method |
| `GET /users/auth/:authType` | complete method - for direct OAuth2 callbacks, without passing through a browser |
| `POST`/`PATCH /users/auth/passthrough` | passthrough - for other apps that would like to have tokens issued by this app |

`:authType` is the key of the auth service in the authentication manager, e.g. `userLocal` or `okta`. The login routes must be listed in the API module's `anonymousAccessRoutes`, otherwise the middleware rejects them with a 401.

Example - local login:

```http
POST http://localhost:2081/users/auth/userLocal
{ "auth": { "password": "AdminPassword" }, "filters": { "email": "admin@node-c.com" } }

201 { "accessToken": "...", "idToken": "...", "refreshToken": "...", "user": { ... } }
```

```mermaid
sequenceDiagram
  participant C as Client
  participant SSO as SSO users controller
  participant AM as AuthenticationManager
  participant AS as Auth service (e.g. userLocal)
  participant U as IAMUsersService
  participant TM as TokenManager
  participant TS as Token store (cacheAuth)
  C->>SSO: POST /users/auth/userLocal { auth, filters }
  SSO->>AM: authenticate({ auth: { type }, filters, step: initiate })
  AM->>U: getUserWithPermissionsData(filters)
  U-->>AM: user + currentPermissions
  AM->>AS: initiate(authData, { context: user })
  AS-->>AM: { valid, mfaUsed }
  alt no MFA
    AM->>AS: complete(...)
    AS-->>AM: { valid }
    AM->>TM: create refresh, access and id tokens
    TM->>TS: store (replacing the user's old tokens)
    AM-->>C: 201 { accessToken, idToken, refreshToken, user }
  else MFA or more steps required
    AM-->>C: { nextStepsRequired: true, ... }
  end
```

What `IAMAuthenticationManagerService.authenticate` does:
1. Picks the auth service for `auth.type`. An unknown type fails.
2. Runs the requested step (initiate by default). For `userLocal`, the user is found first by the `filters` (`findUserBeforeAuth`), then the password is HMAC-hashed with the configured algorithm and secret and compared with the stored hash.
3. If the step was initiate and no MFA was used, the complete step runs right away (unless the step config allows skipping it).
4. If the step returns external tokens (OAuth2), they're kept inside the local tokens.
5. Issues three local JWTs, all stored in the tokens data service, replacing the user's previous tokens of the same type:
   - **refresh token** - signed with `jwtRefreshSecret`, expires after `refreshTokenExpiryTimeInHours` (unless `rememberUser` is set)
   - **access token** - signed with `jwtAccessSecret`, expires after `accessTokenExpiryTimeInMinutes`. Its payload has the `userId` and the refresh token.
   - **id token** - signed with `jwtIdSecret`. Its payload has the **user with permissions** (`getUserWithPermissionsData`, password removed)

   Each token also has the claims that [Token claims](#token-claims) describes. The access and refresh tokens name the auth service that issued them in `authService`, which decides how they're renewed.
6. If more steps are needed (e.g. MFA), it returns `{ nextStepsRequired: true, ... }` with the step's public fields instead.

Every failure returns the same `400 { error: 'Authentication failed.' }`. The real reason for the error is only displayed in the logs (`[Domain.<module>.AuthenticationManager]...`).

## Auth service step config

Each auth service has a default config for its two steps (`getUserAuthenticationConfig`), which can be overriden in the app config (`config.domain.<module>.authServiceSettings.<authType>.steps`). The authentication manager reads it to decide what to do before, during and after the auth service's `initiate` and `complete` methods:

| Option | Step | Meaning |
|---|---|---|
| `authReturnsTokens`, `useReturnedTokens`, `useReturnedTokensAsLocal`, `decodeReturnedTokens` | complete | Handling of tokens returned by the auth service (keep them inside the local tokens, use them *as* the local tokens, decode them for user data) |
| `cache.deleteAfterUse` | complete | Delete the cache entry once it's restored, so that it can only be used by one completion call |
| `cache.populate`, `cache.use`, `cache.settings` | both | Save step data (e.g. the PKCE verifier) in the auth cache under a key such as `state`, and restore it in the next step. Initiate only saves it when its result needs a second step (`mfaUsed`). |
| `cache.required` | complete | Fail the step when there's no cache entry to restore |
| `createUser` | complete | Create the user from the external token payloads if it don't exist |
| `findUser`, `findUserBeforeAuth` | both (initiate and complete) | Look the user up (by the request's `filters`), before or after the auth step |
| `findUserInAuthResultBy` | complete | Find the user by a field of the auth result, e.g. `{ userFieldName: 'email', resultFieldName: 'userData.data.user.email' }` |
| `findUserInExternalTokenPayloads` | complete | Take the user from the external token payloads instead of the database |
| `skipCompleteStepAllowedOnNoMFA` | initiate | Issue the tokens right after initiate when no MFA was used, without running complete |
| `stepResultPublicFields` | both | Fields of the step result that should be returned to the client when more steps are needed (e.g. `authorizationCodeRequestURL`) |
| `validWithoutUser` | both | Allow the step to succeed without a user |

The step data is stored by the data service passed to the authentication manager as `dataUsersAuthCacheService`. For example, `userStepDataItems` in the reference app's `cacheAuth` module.

## Other login methods

### OAuth2 and Okta

`IAMAuthenticationOAuth2Service` implements the Oauth2 authorization code flow with PKCE. `IAMAuthenticationOktaService` (`@node-c/domain-iam-okta`) extends it for Okta OIDC: it always uses PKCE and a nonce, finds the user by `userData.data.user.email` or creates them from the user data (`email`, `firstName`, `lastName`) if needed. The user data in `userData.data.user` is the payload of the id token, merged with the reply of the userinfo endpoint when `userInfoUrl` is set. When the user data has neither an `email` nor a `name`, `getUserDataFromExternalTokenPayloads` returns `null`, and the login fails.

```mermaid
sequenceDiagram
  participant C as Client
  participant API as NodeC app
  participant Cache as Auth cache
  participant P as OAuth2 provider (Okta)
  C->>API: POST /users/auth/okta (initiate)
  API->>API: generate state, PKCE verifier + challenge, nonce
  API->>Cache: save { state, codeVerifier, redirectUri }
  API-->>C: { nextStepsRequired, authorizationCodeRequestURL }
  C->>P: open authorizationCodeRequestURL, log in
  P-->>C: redirect to redirectUri with ?code&state
  C->>API: GET or PATCH /users/auth/okta { code, state }
  API->>Cache: restore codeVerifier by state
  API->>P: exchange code + verifier for tokens
  P-->>API: access, id and refresh tokens
  API->>API: decode the tokens, find or create the user
  API-->>C: { accessToken, idToken, refreshToken, user } (local tokens, wrapping the provider's)
```

The settings go in `authServiceSettings.<authType>.oauth2` of the IAM domain module's config. For a complete example, see [Logging in with Okta](../Recipes/okta-login.md).

| Option | Description |
|---|---|
| `authorizationUrl` | Required. The provider's authorization endpoint, where the user logs in. The initiate step builds the `authorizationCodeRequestURL` from it. |
| `accessTokenGrantUrl` | Required. The provider's token endpoint. The complete step exchanges the authorization code for the provider's tokens there. |
| `redirectUri` | The URL that the provider sends the user back to after the login. It's used when the client doesn't send its own `redirectUri`, and it must also be registered with the provider. |
| `allowedIncomingRedirectUris` | The redirect URIs that clients are allowed to send in the request. It's only needed if clients send their own `redirectUri` - without it, those requests fail. |
| `defaultScope` | The scope that's requested when the client doesn't send one. For Okta, it must include `openid`. |
| `codeChallengeMethod` | The PKCE challenge method. Set it to `'S256'`, since NodeC always hashes the PKCE verifier with SHA-256. |
| `issuerUri` | The provider's issuer, e.g. `https://<your-org>.okta.com`. The access token's `iss` claim has to match it. |
| `accessTokenAudiences` | The audiences that the access token can be issued for. The token's `aud` claim has to match one of them. |
| `userInfoUrl` | The provider's userinfo endpoint. If it's set, the complete step calls it with the access token, and merges the reply into the `userData.data.user` that `getUserDataFromExternalTokenPayloads` receives. Without it, `userData.data.user` holds only the payload of the id token. When the provider returns no id token, `userData.data.user` holds only the reply. The login fails when the call returns an error. |
| `verifyTokensLocally` | Has to be `true` - NodeC then checks the access token's expiry, issuer and audience itself. Checking it through the provider isn't implemented. |
| `clientId`, `clientSecret` | Your app's credentials in the provider. They come from environment variables, mapped with `envKeys`. |

> [!WARNING]
> The access token's signature isn't verified - NodeC only decodes the token and checks its claims.

`refreshExternalAccessToken` renews Okta's tokens with a `refresh_token` grant at `accessTokenGrantUrl`. Okta returns a refresh token only for the `offline_access` scope. The app checks Okta's access token on each request only when `authServiceSettings.<authType>.processExternalTokensOnVerify` is `true`. See [Renewing tokens](#renewing-tokens).

### Federated login (consumer and provider)

A NodeC app can delegate logins to another NodeC app (the provider, e.g. the SSO app) with the `*Consumer` services:
- `IAMAuthenticationConsumerService` (and `IAMAuthenticationUserLocalConsumerService`, `IAMAuthenticationOAuth2ConsumerService`) forward the initiate/complete steps to the provider's endpoints with `httpRequest`, signed with an API key and secret.
- The provider returns its tokens; the consumer uses them **as its own local tokens** (`useReturnedTokensAsLocal`) and takes the user from the provider's id token.
- The consumer's auth services must have the names of the provider's ones (for example `okta` and `userLocal`), because the renewal finds the consumer by the `authService` name that the provider writes into its tokens. See [Renewing tokens](#renewing-tokens).

The consumer's settings go in `authServiceSettings.<authType>.nodeC` of its IAM domain module's config. For a complete example, see [Federated login](../Recipes/federated-login.md).

| Option | Description |
|---|---|
| `baseUrl` | Required. The provider app's address, e.g. `http://localhost:2080`. It usually goes in the config profile, since it's different in every environment. |
| `initiateEndpoint`, `initiateEndpointMethod` | Required. The provider's route for the initiate step, usually `POST /users/auth/<authType>`. |
| `completeEndpoint`, `completeEndpointMethod` | Required. The provider's route for the complete step, usually `PATCH /users/auth/<authType>`. |
| `refreshExternalAccessTokenEndpoint`, `refreshExternalAccessTokenEndpointMethod` | The provider's route that renews its own tokens, usually `PUT /users/tokens`, which calls `IAMAuthenticationManagerService.renewTokens`. A consumer that uses the provider's tokens as its own sends them there, and the provider renews them together with the external tokens inside them (such as Okta's), stores them and returns them. A passthrough consumer sends the provider's tokens that its own tokens carry. |
| `apiKey` | The API key that the provider issued to this app. It's sent in the `Authorization` header, and it comes from an environment variable. |
| `apiSecret` | The secret that the requests are signed with. It's never sent, and it comes from an environment variable. |
| `apiSecretHashingAlgorithm` | The HMAC algorithm of the signature, e.g. `'sha256'`. It has to match the provider's `apiSecretAlgorithm`. Without it, the requests aren't signed. |
| `providerJwtAccessSecret` | The provider's `jwtAccessSecret`. If it's set, `getPayloadsFromExternalTokens` checks the signature of the access token that the provider returns with it, and the login fails when the check fails. Without it, the access token is only decoded, and its expiry, audience and issuer are checked. It comes from an environment variable. |
| `providerJwtIdSecret` | The provider's `jwtIdSecret`. If it's set, `getPayloadsFromExternalTokens` checks the signature of the id token with it, and the login fails when the check fails. Without it, the id token is only decoded, and its expiry, audience and issuer are checked. It comes from an environment variable. |

The consumer calls `baseUrl` followed by the endpoint. It sends the data in the query string for `GET` endpoints, and as a JSON body for the others.

### Passthrough (provider side)

`IAMAuthenticationPassthroughService` skips authentication: the caller (another NodeC app, authenticated with an API key on an `allowedApiKeyRoutes` route) has already authenticated the user, and the provider only finds the user and issues tokens - optionally wrapping external tokens passed in as `externalAccessToken`, `externalIdToken` and `externalRefreshToken`. `IAMAuthenticationPassthroughConsumerService` is the calling side. It's abstract, so the app extends it. It signs tokens of its own that carry the provider's tokens, and it renews the provider's tokens through the provider's `refreshExternalAccessTokenEndpoint`.

### MFA

`IAMAuthenticationUserLocalService` takes a map of MFA services (`Partial<Record<IAMMFAType, IAMMFAService>>`). When the request's auth data has an `mfaType`, the matching service's `initiate`/`complete` runs after the password check, with the auth data (without the password) as its data. The MFA services' data fields have an `mfa` prefix, e.g. `mfaCode`; a failed MFA check fails the login, and a used MFA makes the manager wait for the complete step. A user whose `mfaIsEnabled` field is `true` can't log in without an `mfaType`.

The MFA services follow the same strategy pattern as the authentication services: they receive the user as the `context`, process it and return the result. They don't inject data services and don't save anything. A result can contain:

| Field | Description |
|---|---|
| `publicData` | Data for the client, returned as `mfaPublicData` in the login response (the default step configs of the userLocal service list it in `stepResultPublicFields`) |
| `userDataToUpdate` | Changes to the user's fields, which the authentication manager saves through its `domainUsersEntityService` and also applies to the user it returns and caches |
| `valid` | Whether the MFA check passed |

Each MFA service also lists its secret user fields in `userSecretFields`. The authentication manager removes the secret fields of all its authentication services (`getUserSecretFields`, which for the userLocal service is `password` plus the fields of its MFA services) from the user before it's put into the id token and the login response.

The default complete step config of the userLocal service sets `cache.required` and `cache.deleteAfterUse`. A separate complete call therefore only works after a successful initiate call with the password, and only once per initiate call.

#### TOTP

`IAMMFATOTPService` implements time-based one-time passwords (RFC 6238), as used by authenticator apps. The enrollment is part of the login:

1. **Enrollment.** An initiate call with `mfaType: 'totp'` from a user without a confirmed secret starts the enrollment. The service generates a 20-byte secret, returns it encrypted (AES-256-GCM) as the user's `mfaTOTPSecret` to save, and returns the secret in base32 and an `otpauth://totp/...` URI (usually shown to the user as a QR code) as `mfaPublicData`. Each new initiate call before the confirmation generates a new secret. The complete call with a code from the authenticator app confirms the enrollment: it sets `mfaIsEnabled`, issues the tokens and returns the recovery codes once, as `mfaPublicData.recoveryCodes`. Until then, the user can still log in with only the password.
2. **Login.** The initiate call sends the password with `mfaType: 'totp'`, and returns `{ nextStepsRequired: true }`. The complete call sends `mfaType: 'totp'` and `mfaCode` (or `mfaRecoveryCode`), and returns the tokens.
3. **Replay protection.** A code is accepted in its own time step and `window` steps before and after it. Its step has to be newer than the last accepted one, which is saved on the user. The same code can't be used twice, and neither can an older one.
4. **Recovery codes.** Each recovery code works once, and is removed from the user when it's used. They're case-insensitive. They can't confirm an enrollment.

The service returns changes to these user fields:

| Field | Description |
|---|---|
| `mfaIsEnabled` | Set to `true` when an enrollment is confirmed |
| `mfaTOTPLastUsedStep` | The time step of the last accepted code |
| `mfaTOTPRecoveryCodes` | A JSON array of the recovery codes' HMAC hashes |
| `mfaTOTPSecret` | The encrypted secret. Before `mfaIsEnabled` is set, it's the secret of an enrollment that isn't confirmed yet |

The reference app marks the secret fields and the password with `select: false` in its users entity, so that TypeORM leaves them out of every query. The users domain services load them for the login and the authorization by passing the private option `withHiddenData: true` to `findOne`. The members entity hides its `password` column the same way.

In the reference app, the IAM domain (SSO app) and the standalone domain both use TOTP, each with its own settings, and each manages its users separately - a user enrolls in each of them on its own. Both read their users from their own cache first, so the `update` method of each users domain service removes the user from its cache. The federated API passes the MFA fields on to the SSO app, which checks the code.

The otpauth URI follows the Key URI Format that authenticator apps read, which the e2e tests check. It hasn't been tried with an authenticator app on a phone.

> [!NOTE]
> TOTP is part of the userLocal login only. OAuth2 and Okta logins of a user with TOTP enabled don't ask for a code.

## Where tokens are stored

`IAMTokenManagerService` stores every issued token through a tokens domain service - in the reference app, a Redis entity in `cacheAuth` (`apps/test/src/data/cacheAuth/entities/tokens`) with the primary keys `userId` + `type` and `isArray: true`. This means that every user has a separate list of stored tokens for each token type. The tokens domain service must enable the `create`, `delete`, `find` and `findOne` methods.

- By default, a login or a renewal replaces all of the user's stored tokens of each type that it issues. This ends the user's other sessions, so a user can have only one session at a time. The IAM module's `purgeOldFromData` option controls this, and it is `true` when it isn't set.
- With `purgeOldFromData: false`, a login adds the new tokens to the user's lists, so a user can be logged in on several devices at once. A renewal deletes only the access token, the refresh token and the id token that it replaces.
- A new id token still replaces the user's stored id tokens when its content differs from the user's newest stored id token, for example because the user's data or permissions changed. The `accessToken` field isn't part of the comparison, because it changes on every login and renewal. The user's data is read from the newest stored id token.
- `IAMTokenManagerService` finds the newest id token by its `createdAt` field, which the data module sets when it stores the token. So the token entity needs a creation date column named `createdAt`. The token entities of the reference app get it from `getDefaultEntitySchema`, which marks it with `createDate: true`, so the Redis repository sets it.

With `checkAccessTokenExistenceLocally`, the access token of a request must be one of the user's stored access tokens, and the refresh token of a renewal must be one of the user's stored refresh tokens. So a logout that deletes the stored tokens ends them at once, and a refresh token works for one renewal only. The store entry's TTL is derived from the token expiry and `accessTokenExpiryStorageTTLMultiplier` / `refreshTokenExpiryStorageTTLMultiplier`.

## Token claims

Besides `data`, `exp` and `iat`, every token that `IAMTokenManagerService` signs has these claims:

| Claim | Value |
|---|---|
| `aud` | The module's `jwtAudience`, which defaults to the module name. `verify` accepts a token only when its `aud` is `jwtAudience` or one of `jwtAcceptedAudiences`. The check runs for the access, refresh and id tokens. |
| `iss` | The module name. |
| `jti` | A v7 UUID, unique for each token. A JWT depends only on its payload and secret, and `iat` and `exp` count whole seconds. Without a unique id, a renewal in the same second as the login would sign a token identical to the one it replaces, and deleting the replaced token from the store would delete the new one too. |
| `data.authService` | In the access and refresh tokens, the name of the auth service that issued them, for example `userLocal` or `okta`. A consumer app renews a provider's tokens through its own auth service with the same name. See [Renewing tokens](#renewing-tokens). |

In the reference app, the apps accept each other's tokens only where they share them:

| Domain module | Signs `aud` | Accepts `aud` |
|---|---|---|
| `iam` (the IAM app, behind the SSO and delegated APIs) | `iam` | `iam` |
| `coursePlatformFederated` | `coursePlatformFederated` (its id tokens) | `coursePlatformFederated`, `iam` |
| `coursePlatformMembers` | `coursePlatformMembers` | `coursePlatformMembers` |
| `coursePlatformStandalone` | `coursePlatformStandalone` | `coursePlatformStandalone` |

The federated domain accepts `iam`, because it uses the IAM app's access and refresh tokens as its own.

The `coursePlatformMembers` domain logs in the members of the `members` table, whose primary key is the email. Its `defaultUserIdentifierField` is `email`, so its tokens carry the member's email as `data.userId`, and the authorization finds the member by the email too.

## Authenticating requests

```mermaid
flowchart TD
  R[Request] --> A{Path + method in<br/>anonymousAccessRoutes?}
  A -- yes --> AN[locals.isAnonymous = true<br/>access control skipped] --> N[next]
  A -- no --> K{Authorization:<br/>ApiKey ...?}
  K -- yes --> KV{Key and signature valid,<br/>route in allowedApiKeyRoutes?}
  KV -- no --> F403[403, empty body]
  KV -- yes --> AK[locals.isApiKeyRoute = true<br/>access control skipped] --> N
  K -- no --> B[Bearer token]
  B --> V{Access token valid?}
  V -- expired + matching refresh token --> RN[Issue new tokens<br/>in the Authorization header] --> ID
  V -- invalid / expired --> F401[401, empty body]
  V -- valid --> ID[Merge the stored id token<br/>into the token content]
  ID --> U[locals.user = token user<br/>or a DB lookup if localSearchForUsersEnabledOnAuthorization]
  U --> N
```

`HTTPAuthorizationMiddleware` runs on every route of every HTTP API module, **before routing**:
1. **Anonymous routes** - if the path and method match the module config's `anonymousAccessRoutes`, sets `req.locals.isAnonymous` and continues. Access control is skipped for these.
2. **API keys** - `Authorization: ApiKey <key> [<signature>]`. The key must equal the module's `apiKey`. If `apiSecret` and `apiSecretAlgorithm` are set, the signature must be the HMAC of the query string (GET), the JSON body or the path. The route must also be in `allowedApiKeyRoutes`, if any are configured. Sets `req.locals.isApiKeyRoute`, and access control is skipped.
3. **Bearer tokens** - `Authorization: Bearer <accessToken> [<refreshToken>]`. The middleware reads no cookies, so browser clients send the tokens in this header too.
   - The access token is verified. If `checkAccessTokenExistenceLocally` is set, the same token must also be stored for the user in the token store.
   - The user's stored **id token** is looked up by `userId` and merged into the token content - this is where `req.locals.user` comes from.
   - If the access token has expired and a matching refresh token was sent, new access, refresh and id tokens are issued. With `checkAccessTokenExistenceLocally`, the refresh token must also be stored for the user. The new tokens are returned in the response's `Authorization: Bearer <access> <refresh>` header. [Renewing tokens](#renewing-tokens) describes who renews them.
   - If the token content has no user and `localSearchForUsersEnabledOnAuthorization` is set, the user is loaded with `getUserWithPermissionsData` on every request instead.

Failures end the request with 401 (403 for API keys) and an **empty body**. This includes requests to routes that don't exist, since the middleware runs before routing.

## Renewing tokens

A request renews its tokens when it sends `Authorization: Bearer <accessToken> <refreshToken>` and either the access token has expired, or the external token inside it has (for an auth service with `processExternalTokensOnVerify`). The new tokens come back in the response's `Authorization` header, and the request goes on.

### How the token manager renews tokens

`IAMTokenManagerService.verifyAccessToken` finds the auth service named in the token's `authService`. When that service uses the provider's tokens as its own (`useReturnedTokensAsLocal`), only the provider can renew them, so they're renewed through the provider whichever token expired. Otherwise the app renews them itself, and asks the external provider only for an expired external token.

```mermaid
flowchart TD
  A(["Access token or its external token expired"]) --> B{"The provider's tokens,<br/>or the external token expired?"}
  B -- no --> H["Sign new local tokens,<br/>with the renewed external tokens if any"]
  B -- yes --> C["authService.refreshExternalAccessToken"]
  C --> D{"Renewal failed, or a consumer<br/>got no new tokens?"}
  D -- yes --> E(["Delete the stored tokens, answer 401"])
  D -- no --> F{"useReturnedTokensAsLocal?"}
  F -- yes --> G["Store the returned tokens as local"]
  F -- no --> H
  G --> I(["Delete the replaced tokens, return the new ones"])
  H --> I
```

The same setting decides which tokens the auth service sends to the provider. A consumer's `refreshExternalAccessToken` sends the `{ accessToken, refreshToken }` that it receives to the provider's `refreshExternalAccessTokenEndpoint`. The provider deletes the tokens that it replaces, so the consumer refuses a reply without a new access token and a new refresh token. The token manager then handles it like a failed renewal: it deletes the stored tokens and answers 401.

```mermaid
flowchart TD
  A{"useReturnedTokensAsLocal?"} -- yes --> B["Send the local tokens<br/>(federated: the IAM tokens)"]
  A -- no --> C["Send the external tokens inside the local ones<br/>(passthrough: the IAM tokens, Okta service: Okta's tokens)"]
  B --> D["PUT /users/tokens or the provider's token endpoint"]
  C --> D
  D --> E{"A NodeC consumer, and the reply lacks<br/>a new access or refresh token?"}
  E -- yes --> F(["Throw: the token manager deletes<br/>the stored tokens and answers 401"])
  E -- no --> G(["Return the renewed tokens"])
```

### Examples from the reference app

The reference app has an IAM app with two APIs, the SSO API and the delegated API, which both call the same IAM domain and its token store. The federated and standalone apps log users in through the SSO API. In the diagrams below, each box is one app. Its API layer receives the HTTP requests and passes them to its domain layer, which verifies, signs and stores the tokens and calls the other apps.

#### Delegated API: password login and renewal

The client logs in through the SSO API and sends the tokens to the delegated API. The tokens carry no external token, so the IAM domain renews them itself.

```mermaid
sequenceDiagram
  participant C as Client
  box rgba(194,37,92,0.08) IAM app
    participant SSO as SSO API
    participant DEL as Delegated API
    participant IAM as IAM domain
  end
  Note over C,IAM: Login: the IAM domain issues the tokens
  C->>SSO: POST /users/auth/userLocal (email, password)
  SSO->>IAM: authenticate (userLocal)
  IAM->>IAM: check the password, sign + store the tokens (authService: userLocal)
  IAM-->>SSO: tokens
  SSO-->>C: tokens
  Note over C,IAM: Renewal: the access token expired
  C->>DEL: request with the expired access token and the refresh token
  DEL->>IAM: verifyAccessToken
  IAM->>IAM: verify the access token (aud iam): it expired
  IAM->>IAM: verify the refresh token, find it in the store
  IAM->>IAM: sign + store new tokens, delete the replaced ones
  IAM-->>DEL: new tokens
  DEL-->>C: response + new tokens in the Authorization header
```

#### Delegated API: Okta login and renewal

After an Okta login, the tokens carry Okta's tokens. When Okta's access token expires, the IAM domain renews it with Okta directly, and the SSO API takes no part.

```mermaid
sequenceDiagram
  participant C as Client
  box rgba(194,37,92,0.08) IAM app
    participant SSO as SSO API
    participant DEL as Delegated API
    participant IAM as IAM domain
  end
  participant OK as Okta
  Note over C,OK: Login: the IAM domain issues the tokens
  C->>SSO: GET /users/auth/okta (code, state)
  SSO->>IAM: complete (okta)
  IAM->>OK: exchange the code
  OK-->>IAM: Okta tokens
  IAM->>IAM: sign + store tokens that carry the Okta tokens (authService: okta)
  IAM-->>SSO: tokens
  SSO-->>C: tokens
  Note over C,OK: Renewal: the Okta token expired
  C->>DEL: request with the tokens
  DEL->>IAM: verifyAccessToken
  IAM->>IAM: verify the access token (aud iam): the Okta token inside it expired
  IAM->>IAM: verify the refresh token, find it in the store
  IAM->>OK: refresh_token grant
  OK-->>IAM: new Okta tokens
  IAM->>IAM: sign + store new tokens, delete the replaced ones
  IAM-->>DEL: new tokens
  DEL-->>C: response + new tokens in the Authorization header
```

#### Federated app: Okta login and renewal

The federated app logs users in through the SSO API and uses the IAM tokens as its own (`useReturnedTokensAsLocal`), so both apps store the same tokens. It renews them through the SSO API's `PUT /users/tokens`, and the IAM domain renews Okta's tokens inside them, signs and stores the new tokens and returns them.

```mermaid
sequenceDiagram
  participant C as Client
  box rgba(0,168,107,0.1) Federated app
    participant FA as Federated API
    participant FD as Federated domain
  end
  box rgba(194,37,92,0.08) IAM app
    participant SSO as SSO API
    participant IAM as IAM domain
  end
  participant OK as Okta
  Note over C,OK: Login: the IAM domain issues the tokens
  C->>FA: GET /users/auth/okta (code, state)
  FA->>FD: authenticate (okta)
  FD->>SSO: PATCH /users/auth/okta
  SSO->>IAM: complete (okta)
  IAM->>OK: exchange the code
  OK-->>IAM: Okta tokens
  IAM->>IAM: sign + store IAM tokens that carry the Okta tokens (authService: okta)
  IAM-->>SSO: IAM tokens
  SSO-->>FD: IAM tokens
  FD->>FD: store them as its own
  FD-->>FA: tokens
  FA-->>C: tokens
  Note over C,OK: Renewal: the Okta token expired
  C->>FA: request with the tokens
  FA->>FD: verifyAccessToken
  FD->>FD: aud iam accepted, the Okta token inside expired
  FD->>SSO: PUT /users/tokens { accessToken, refreshToken }
  SSO->>IAM: renewTokens
  IAM->>IAM: the Okta token expired
  IAM->>OK: refresh_token grant
  OK-->>IAM: new Okta tokens
  IAM->>IAM: sign + store new IAM tokens, delete the replaced ones
  IAM-->>SSO: new IAM tokens
  SSO-->>FD: new IAM tokens
  FD->>FD: store them as its own
  FD-->>FA: new tokens
  FA-->>C: response + new tokens in the Authorization header
```

#### Federated app: password login and renewal

After a password login, the tokens carry no external token. The federated domain still renews them through the SSO API, because its `userLocal` consumer, which the token's `authService` names, uses the IAM tokens as its own.

```mermaid
sequenceDiagram
  participant C as Client
  box rgba(0,168,107,0.1) Federated app
    participant FA as Federated API
    participant FD as Federated domain
  end
  box rgba(194,37,92,0.08) IAM app
    participant SSO as SSO API
    participant IAM as IAM domain
  end
  Note over C,IAM: Login: the IAM domain issues the tokens
  C->>FA: POST /users/auth/userLocal (email, password)
  FA->>FD: authenticate (userLocal)
  FD->>SSO: POST /users/auth/userLocal
  SSO->>IAM: authenticate (userLocal)
  IAM->>IAM: check the password, sign + store IAM tokens (authService: userLocal)
  IAM-->>SSO: IAM tokens
  SSO-->>FD: IAM tokens
  FD->>FD: store them as its own
  FD-->>FA: tokens
  FA-->>C: tokens
  Note over C,IAM: Renewal: the access token expired
  C->>FA: request with the expired access token and the refresh token
  FA->>FD: verifyAccessToken
  FD->>FD: aud iam accepted, the access token expired
  FD->>FD: its userLocal consumer uses the IAM tokens as local
  FD->>SSO: PUT /users/tokens { accessToken, refreshToken }
  SSO->>IAM: renewTokens
  IAM->>IAM: verify the refresh token, find it in the store
  IAM->>IAM: sign + store new IAM tokens, delete the replaced ones
  IAM-->>SSO: new IAM tokens
  SSO-->>FD: new IAM tokens
  FD->>FD: store them as its own
  FD-->>FA: new tokens
  FA-->>C: response + new tokens in the Authorization header
```

#### Standalone app: passthrough login and renewal

The standalone app checks the password itself, gets IAM tokens through the SSO API's passthrough login, and signs tokens of its own that carry them. When the IAM token inside expires, its passthrough consumer sends the IAM tokens to the same `PUT /users/tokens`, and the standalone domain wraps the renewed ones in new tokens of its own.

```mermaid
sequenceDiagram
  participant C as Client
  box rgba(0,168,107,0.1) Standalone app
    participant TA as Standalone API
    participant TD as Standalone domain
  end
  box rgba(194,37,92,0.08) IAM app
    participant SSO as SSO API
    participant IAM as IAM domain
  end
  Note over C,IAM: Login: both domains issue tokens
  C->>TA: POST /users/auth/userLocal (email, password)
  TA->>TD: authenticate (userLocal)
  TD->>TD: check the password
  TD->>SSO: /users/auth/passthrough
  SSO->>IAM: authenticate (passthrough)
  IAM->>IAM: sign + store IAM tokens
  IAM-->>SSO: IAM tokens
  SSO-->>TD: IAM tokens
  TD->>TD: sign + store standalone tokens that carry the IAM tokens
  TD-->>TA: standalone tokens
  TA-->>C: standalone tokens
  Note over C,IAM: Renewal: the IAM token expired
  C->>TA: request with the standalone tokens
  TA->>TD: verifyAccessToken
  TD->>TD: the IAM token inside expired
  TD->>SSO: PUT /users/tokens { accessToken, refreshToken }
  SSO->>IAM: renewTokens
  IAM->>IAM: renew + store the IAM tokens, delete the replaced ones
  IAM-->>SSO: new IAM tokens
  SSO-->>TD: new IAM tokens
  TD->>TD: sign + store standalone tokens that carry the new IAM tokens
  TD-->>TA: new tokens
  TA-->>C: response + new tokens in the Authorization header
```

The passthrough consumer's request body holds the IAM tokens from inside the standalone tokens:

```json
{
  "accessToken": "<IAM access token>",
  "refreshToken": "<IAM refresh token>"
}
```

## Configuration

### The API module (`config.api.<moduleName>`)

| Option | Description |
|---|---|
| `anonymousAccessRoutes` | The routes that can be called without logging in, e.g. `{ '/users/auth/userLocal': [HttpMethod.POST] }`. The paths can contain `:param` placeholders. Access control is skipped for these routes. |
| `apiKey` | The API key that other apps have to send to call this module. It comes from `API_<MODULE>_API_KEY`. |
| `apiSecret` | The secret that other apps sign their requests with. It comes from `API_<MODULE>_API_SECRET`. |
| `apiSecretAlgorithm` | The HMAC algorithm of the signature, e.g. `'sha256'`. The signature is only checked if both this and `apiSecret` are set. |
| `allowedApiKeyRoutes` | The routes that can be called with the API key, in the same format as `anonymousAccessRoutes`. Without it, the key can call every route - always set it. |
| `localSearchForUsersEnabledOnAuthorization` | Load the user from the database on every request, if the token has no user data. Without it, such requests continue with an empty `req.locals.user`. |

### The IAM domain module (`config.domain.<moduleName>`)

| Option | Description |
|---|---|
| `accessTokenExpiryTimeInMinutes` | How long access tokens are valid. The default is 24 hours. |
| `refreshTokenExpiryTimeInHours` | How long refresh tokens and id tokens are valid. The default is 24 hours. |
| `accessTokenExpiryStorageTTLMultiplier`, `refreshTokenExpiryStorageTTLMultiplier` | How much longer than their lifetime the tokens are kept in the token store. The default is `1`. |
| `jwtAccessSecret` | The secret that access tokens are signed with. It comes from `DOMAIN_<MODULE>_JWT_ACCESS_SECRET`. |
| `jwtIdSecret` | The secret that id tokens are signed with. It comes from `DOMAIN_<MODULE>_JWT_ID_SECRET`. |
| `jwtRefreshSecret` | The secret that refresh tokens are signed with. It comes from `DOMAIN_<MODULE>_JWT_REFRESH_SECRET`. |
| `jwtAudience` | The `aud` claim of the tokens that the module signs. The default is the module name. |
| `jwtAcceptedAudiences` | The other audiences that the module accepts, for example the provider's module name in a consumer that uses the provider's tokens as its own. See [Token claims](#token-claims). |
| `checkAccessTokenExistenceLocally` | Also require the access token of a request, and the refresh token of a renewal, to be stored for the user in the token store. See [Where tokens are stored](#where-tokens-are-stored). |
| `defaultUserIdentifierField` | The user field that identifies users, usually `'id'`. Its value is saved in the tokens and used to find the user. |
| `purgeOldFromData` | Delete all of the user's stored tokens of each issued type on a login or a renewal, so that a user can have only one session at a time. It is `true` when it isn't set. Set it to `false` to let a user be logged in on several devices at once. See [Where tokens are stored](#where-tokens-are-stored). |
| `authServiceSettings.<authType>.oauth2` | The OAuth2 settings - see [OAuth2 and Okta](#oauth2-and-okta). |
| `authServiceSettings.<authType>.nodeC` | The federated login settings - see [Federated login](#federated-login-consumer-and-provider). |
| `authServiceSettings.userLocal.secretKey.secretKeyHMACAlgorithm` | The HMAC algorithm for passwords, e.g. `'sha256'`. Passwords are stored as the HMAC of the plain password. |
| `authServiceSettings.userLocal.secretKey.hashingSecret` | The HMAC secret for passwords. It comes from an environment variable (`DOMAIN_IAM_USER_LOCAL_PASSWORD_SECRET` in the reference app). Without it or the algorithm, password logins fail. |
| `authServiceSettings.<authType>.steps` | Optional changes to the auth type's default step config - see [Auth service step config](#auth-service-step-config). |
| `mfaServiceSettings.totp.accountNameField` | The user field shown as the account name in authenticator apps, e.g. `'email'`. |
| `mfaServiceSettings.totp.algorithm` | The HMAC algorithm of the codes: `AppConfigDomainIAMMFATOTPAlgorithm.SHA1` (what most authenticator apps support), `SHA256` or `SHA512`. |
| `mfaServiceSettings.totp.digits` | The number of digits of a code, usually `6`. |
| `mfaServiceSettings.totp.issuer` | The issuer shown in authenticator apps. |
| `mfaServiceSettings.totp.periodInSeconds` | The length of a time step, usually `30`. |
| `mfaServiceSettings.totp.recoveryCodesCount` | The number of recovery codes generated when an enrollment is confirmed. |
| `mfaServiceSettings.totp.window` | The number of time steps before and after the current one in which a code is still accepted, usually `1`. |
| `mfaServiceSettings.totp.secretEncryptionKey` | The AES-256-GCM key for the TOTP secrets, as 64 hex characters. It comes from an environment variable (`DOMAIN_IAM_MFA_TOTP_SECRET_ENCRYPTION_KEY` in the reference app). Changing it makes the saved secrets unreadable. |
| `mfaServiceSettings.totp.recoveryCodeHashingSecret` | The HMAC secret for the recovery codes. It comes from an environment variable (`DOMAIN_IAM_MFA_TOTP_RECOVERY_CODE_HASHING_SECRET` in the reference app). |

The reference app's values are in `apps/test/src/config/config.common.ts`. Secrets come from the environment.

> [!WARNING]
> `req.locals.user` comes from the id token issued at login, not from the database - changes to a user's roles, permissions or assigned resources only apply after they log in again.

> [!TIP]
> Every login failure returns the same `400 { error: 'Authentication failed.' }`, on purpose. The actual reason is in the logs, under `[Domain.<module>.AuthenticationManager]`.

---

Previous: [ClickHouse](../Data/clickhouse.md) · Next: [Access Control](./access-control.md)
