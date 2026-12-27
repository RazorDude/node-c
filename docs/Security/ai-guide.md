# AI Guide - Security

Checklists for working on authentication and permissions. See the [main AI guide](../ai-guide.md) for the repo map and conventions, and the [Fundamentals AI guide](../Fundamentals/ai-guide.md) for a table of failed-request causes.

## Key files

| Concern | File |
|---|---|
| Request authentication | `packages/api-http/src/middlewares/http.middlewares.authorization.ts` |
| Access control | `packages/api-http/src/interceptors/http.interceptors.accessControl.ts` |
| Permission evaluation | `packages/domain-iam/src/services/authorization/iam.authorization.service.ts` |
| Login | `packages/domain-iam/src/services/authenticationManager/iam.authenticationManager.service.ts` |
| Tokens | `packages/domain-iam/src/services/tokenManager/iam.tokenManager.service.ts` |
| Login methods | `packages/domain-iam/src/services/authentication*/`, `packages/domain-iam-okta/src/services/authenticationOkta/` |
| CORS | `packages/api-http/src/middlewares/http.middlewares.cors.ts` |
| User with permissions (reference app) | `apps/test/src/domain/iam/services/users/users.service.ts` |
| Permission seeds (reference app) | `apps/test/src/data/db/seeds/common/` |

## Before changing a permission

1. List the user's permissions for the same module and resource context in id order - only the first one that passes applies.
2. Check that every `userFieldName` relation is loaded in `getUserWithPermissionsData`.
3. Check that every input path starts with `body`, `headers`, `params` or `query`, and that it exists *before* DTO validation (access control sees the raw input).
4. Anchor regexes with `^...$`.
5. Remember the user has to log in again to get the new permissions.

## Before changing authentication

1. Find the auth service's default step config (`getUserAuthenticationConfig`) - most behaviour is driven by it, and overrides go in `authServiceSettings.<authType>.steps`.
2. New public routes (sign-up, callbacks) go in `anonymousAccessRoutes`.
3. Keep every failure as `ApplicationError('Authentication failed.')` and log the reason - don't leak it to the client.
4. TOTP is the only MFA implementation (`IAMMFATOTPService`). Other MFA types need an `IAMMFAService` subclass, passed to the userLocal auth service in its `mfaServices` map. Users with `mfaIsEnabled` can't log in with only a password.
5. An API module without IAM providers only serves anonymous routes - adding protected routes means providing the authorization service, token manager and (to load users) authentication manager.
6. Keep the token manager working without a token store. Its token store and its auth services are optional, and its guards for them stay.
7. A renewal runs inside the request that finds the tokens expired. Follow it in [Renewing tokens](./authentication.md#renewing-tokens): the token manager picks the auth service named in the token's `authService`, and that service's `useReturnedTokensAsLocal` decides whether the provider renews the tokens or the app signs them itself.

## Things that are easy to get wrong

- Access control runs before the handler's DTO validation, so query values are still strings (`testValue` compares them as numbers and booleans too).
- `req.locals.user` comes from the id token, not the database - permission and relation changes need a new login. The users cache can make even a new login stale.
- Only the granting permission's output rules apply, and `forbiddenInputData` clears the whole field, not just the matching items.
- A route param is `params.id`, not `query.params.id` - a path that never exists is *set* from the user value and grants access.
- The 403 body never says why access was denied - only the log does.
- API-key requests skip access control entirely - always set `allowedApiKeyRoutes`.
- A consumer renews a provider's token through its own auth service with the name in the token's `authService`, so the consumer's auth services need the provider's names, and the token manager needs them too. A token that names an auth service that the consumer doesn't have can't be renewed, and the request gets 401.
- A provider deletes the tokens that its renewal replaces. A NodeC consumer therefore refuses a renewal reply without a new access token and a new refresh token, instead of keeping the old ones.
- The renewal that fails at the provider deletes the session's stored tokens. The renewal that succeeds without `purgeOldFromData` deletes only the replaced tokens, so the user's other sessions stay.
