# Federated Login

Run one SSO app that owns the users and their passwords, and let your other NodeC apps log users in through it. The other apps never see a password or need the users table - they get the SSO app's tokens and user data. In the reference app, the SSO API (`apps/test/src/api/sso`, port 2080) is the provider, and the federated course platform (`apps/test/src/domain/coursePlatformFederated`, port 2060) is a consumer. For how it works, see [Authentication](../Security/authentication.md#federated-login-consumer-and-provider).

```mermaid
sequenceDiagram
  participant C as Client
  participant App as Consumer app
  participant SSO as SSO app (provider)
  C->>App: POST /users/auth/userLocal { auth, filters }
  App->>SSO: POST /users/auth/userLocal (API key + signature)
  SSO->>SSO: check the password, issue tokens
  SSO-->>App: { accessToken, idToken, refreshToken, user }
  App->>App: store the tokens as its own
  App-->>C: { accessToken, idToken, refreshToken, user }
```

## 1. The provider (SSO app)

A normal NodeC app with local login (see [Authentication](../Security/authentication.md#logging-in)) and the login routes open:

```typescript
// config.common.ts - api.sso
anonymousAccessRoutes: { '/users/auth/userLocal': [HttpMethod.PATCH, HttpMethod.POST] },
allowedApiKeyRoutes: { '/users/tokens': [HttpMethod.PUT] }
```

The consumer renews the tokens through the provider, so that both apps keep the same tokens. Add a `PUT /users/tokens` route that passes the body (`{ accessToken, refreshToken }`) to `IAMAuthenticationManagerService.renewTokens`, and open it to the consumer's API key.

Each token names the provider's auth service that issued it in its `authService` field. The consumer renews a token through its own auth service with the same name, so give the consumer's auth services the names of the provider's ones (here `userLocal`), and give each of them the API key.

## 2. The consumer's auth service

```typescript
@Injectable()
export class DomainAuthenticationUserLocalConsumerService extends IAMAuthenticationUserLocalConsumerService<UserFields, UserFields> {
  constructor() {
    super('userLocal');
  }
}
```

Pass it to the consumer's authentication manager under `userLocal`, like any other auth service.

## 3. The consumer's config

```typescript
// config.common.ts - domain.<consumer>.authServiceSettings
userLocal: {
  nodeC: {
    apiSecretHashingAlgorithm: 'sha256',
    completeEndpoint: '/users/auth/userLocal',
    completeEndpointMethod: HttpMethod.PATCH,
    initiateEndpoint: '/users/auth/userLocal',
    initiateEndpointMethod: HttpMethod.POST,
    refreshExternalAccessTokenEndpoint: '/users/tokens',
    refreshExternalAccessTokenEndpointMethod: HttpMethod.PUT
  }
}

// config.profile.<env>.ts
userLocal: { nodeC: { baseUrl: 'http://localhost:2080' } }
```

```bash
# env file - mapped to authServiceSettings.userLocal.nodeC.apiKey / apiSecret through envKeys
DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_API_KEY=...
DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_API_SECRET=...
```

Open the consumer's own login routes in its `anonymousAccessRoutes`, the same way as on the provider.

> [!WARNING]
> The consumer uses the provider's tokens **as its own** and verifies them with its own `jwtAccessSecret`, `jwtIdSecret` and `jwtRefreshSecret`, so these must be the same as the provider's.

> [!TIP]
> The same pattern works for Okta, with `IAMAuthenticationOAuth2ConsumerService` and `nodeC` settings pointing at the provider's `/users/auth/okta` routes: the provider talks to Okta, and the consumers only talk to the provider.

## 4. Renewing the tokens

A request renews its tokens when it sends `Authorization: Bearer <accessToken> <refreshToken>` and the access token has expired. The consumer's token manager finds the auth service named in the token's `authService`. The consumer's auth services use the provider's tokens as their own (`useReturnedTokensAsLocal`, which is on by default for consumers), so the token manager never signs new tokens itself: it renews them through the provider and stores the tokens that the provider returns.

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

The consumer's auth service sends its own tokens, which are the provider's, to the provider's `PUT /users/tokens`. The provider renews them, together with any external token inside them, such as Okta's, and deletes the ones that it replaced. So the consumer refuses a reply without a new access token and a new refresh token, and the token manager then deletes the stored tokens and answers 401.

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

The new tokens come back in the response's `Authorization` header, and the request goes on. For the full renewal of a password login and of an Okta login through the provider, step by step, see the sequence diagrams in [Authentication](../Security/authentication.md#examples-from-the-reference-app).

---

Previous: [Logging in with Okta](./okta-login.md) · Next: [End-to-end tests](../Testing/e2e.md)
