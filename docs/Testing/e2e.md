# End-to-end Tests

The e2e suite runs real HTTP requests against the reference app (`apps/test`) with all of its storages: MySQL (main and configs databases), Postgres (the tournaments of the `dbPostgres` data module), ClickHouse (audit: the user login logs and the course audit log) and Redis/Valkey (the caches, including the `cacheHashmap` module, which stores its entries in a Redis hashmap, the `cacheCluster*` and `cacheSentinel*` modules, which run against a Valkey cluster and a Valkey Sentinel setup, and the `cacheRedisStandalone` module, which runs against a Redis server).

## Running

```bash
# build the packages and apps/test first - the apps, migrations and seeds all run from dist
npm run test
npm run test:report-coverage # deletes the previous report, then writes a text + HTML report to coverage/report
```

`npm run test:report-coverage` exits with an error when statements are below 99.62%, branches below 98.42%, functions below 99.59% or lines below 99.62%.

The config is [test/vitest.config.ts](https://github.com/RazorDude/node-c/blob/master/test/vitest.config.ts) and the setup is [test/vitest.globalSetup.ts](https://github.com/RazorDude/node-c/blob/master/test/vitest.globalSetup.ts).

## What the global setup does

```mermaid
flowchart LR
  A[Stop old app servers] --> B[Recreate MySQL DBs<br/>main + configs]
  B --> C[Run migrations + seeds<br/>from dist, by timestamp]
  C --> P[Recreate the Postgres DB<br/>+ migrations]
  P --> O[Recreate the auth mock's<br/>SQLite DB + seeds]
  O --> D[Recreate ClickHouse<br/>audit DB]
  D --> E[Flush Valkey<br/>and Redis]
  E --> F[Start apps with<br/>NODE_V8_COVERAGE]
  F --> G[Run spec files 00, 01, ...<br/>sequentially]
```

1. Stops any app/SSO servers still running from a previous run (by port).
2. Drops and recreates the main and configs MySQL databases, regenerates the datasource files (`DATASOURCE_ENV=endToEndTests`) and runs the migrations - **seeds run together with the migrations**, ordered by timestamp.
3. Drops and recreates the Postgres database of the `dbPostgres` data module, through the server's default `postgres` database, because Postgres can't drop the database of its open connection. It then regenerates the module's datasource file and runs its migrations. The `DATA_DB_POSTGRES_*` environment variables point at the server.
4. Deletes the auth mock's SQLite database (`apps/test/auth-mock.sqlite`), regenerates its datasource file and runs its migrations and seeds.
5. Drops and recreates the ClickHouse audit database and its tables: `userLoginLogs`, `entityAuditLogs`, and `dataModuleVariantLoginLogs`, which only the `clickHouseDatetimes` startup variant writes to, so that its rows don't show up in the login logs of the running apps.
6. Flushes both Valkey instances, the Redis instance of the `cacheRedisStandalone` data module, every master of the Valkey cluster and the Sentinel primary. The `DATA_CACHE_REDIS_STANDALONE_*` environment variables point at the Redis instance, and the apps don't start without it.
7. Deletes the old log file and starts the apps (`npm run start:apps-test:direct`) with `NODE_V8_COVERAGE=coverage/results-data`.

App logs go to `logs/app_logs_<NODE_ENV>.txt` - the first place to look when a request returns an unexpected 400/403/500.

## Layout

```
apps/test/test/e2e/
  00.general.e2e.spec.ts
  01.admin.loginAndSingleServiceFind.e2e.spec.ts
  02.admin.createAndMultiServiceFind.e2e.spec.ts
  03.admin.singleServiceFindOne.e2e.spec.ts
  04.admin.bulkCreate.e2e.spec.ts
  05.admin.multiServiceFindOne.e2e.spec.ts
  06.admin.update.e2e.spec.ts
  07.admin.delete.e2e.spec.ts
  08.users.loginAndPermissions.e2e.spec.ts
  09.additionalUsers.noAccessChecks.e2e.spec.ts
  10.federated.loginAndDelegatedParity.e2e.spec.ts
  11.standalone.loginAndDelegatedParity.e2e.spec.ts
  12.delegated.oktaLogin.e2e.spec.ts
  13.delegated.totpLogin.e2e.spec.ts
  14.members.loginAndPermissions.e2e.spec.ts
  common/
    e2e.common.ts              - BASE_URL_COURSE_PLATFORM_DELEGATED, BASE_URL_COURSE_PLATFORM_FEDERATED,
                                 BASE_URL_COURSE_PLATFORM_MEMBERS, BASE_URL_COURSE_PLATFORM_STANDALONE,
                                 BASE_URL_AUTH_MOCK, BASE_URL_SSO, loginUser,
                                 findUserByEmail, findCourseAuditLogs, requestCourses, requestCoursesWithBody,
                                 decodeTokenPayload, authorizeWithAuthMock, readEndToEndTestsEnv, signTestToken,
                                 signStoredTestToken, storeTestToken,
                                 runStartupVariant, sendRawHttpRequest, enrollWithAuthMock, getTOTPCode,
                                 initiateTOTPLogin, completeUserLocalLogin, waitForFreshTOTPStep
    e2e.common.definitions.ts  - TestCourse, TestTokenPayload, TestUser, TestUserLoginLog, TestRequest, ...
  scripts/                     - the startup variant scripts (startWithAppVariant, startWithDataModuleVariant,
                                 startWithRedisSchemaVariant, startWithRedisStoreVariant, ...)
```

- Only files matching `[0-9][0-9].*.e2e.spec.ts` are included.
- Files run **sequentially in alphabetical order** (`fileParallelism: false` plus an alphabetical sequencer), and they share one database. Later files see the data created, updated and (soft-)deleted by earlier ones - e.g. course 1 is soft-deleted in `07`, so `08` can't rely on it.
- New files get the next number. A file that needs fresh data should create it itself, or the data should be added as a seed.
- `13.delegated.totpLogin` turns on MFA for user 0 and user 1, so they can't log in with only a password in later files.

## Seeded users and roles

| Id | Email | Password | Role | Assigned courses | Notes |
|---|---|---|---|---|---|
| 1 | admin@node-c.com | AdminPassword | 1 (Admin) | - | full access |
| 2 | user0@node-c.com | User0Password | 2 (User) | 1, 4 | |
| 3 | user1@node-c.com | User1Password | 2 (User) | none | `isVerified = 0` |
| 4 | user2@node-c.com | User2Password | 2 (User) | 1 | account status "Suspended" (`userLoginAllowed = 0`) |
| 5 | user3@node-c.com | User3Password | 3 | 1, 2, 3, 4 | only has a permission for `otherModule` |

The framework's login flow doesn't check `isVerified` or `userLoginAllowed` - both users can log in unless the app adds that check.

The initial data seed creates users 2-5 with role 2. The `AdditionalUsersNoAccessChecks` seed then moves user 3 (id 5) to role 3, removes user 1's (id 3) courses and assigns course 4 to user 0 (id 2).

The `Members` seed adds the `members` table's two members, `member0@node-c.com` with the password `User0Password` and `member1@node-c.com` with `User1Password`. Both have role 5 (Member), whose only permission lets a member find their own row through the members API.

The permissions are in the seeds in `apps/test/src/data/db/seeds/common` - see [Access Control](../Security/access-control.md) for how they're evaluated.

## Writing tests

- Use the helpers from `common/e2e.common.ts` (`loginUser`, `findUserByEmail`, ...) instead of repeating the requests.
- When a test depends on data changed by earlier files, compare against the admin's result for the same query instead of hardcoding the expected values.
- Don't put `expect` inside conditionals - check the individual properties of the affected items.
- Put shared types in `common/e2e.common.definitions.ts`.
- Give each spec file exactly one `describe` block, and never put a `describe` inside another one. When several cases share state, declare the variables at the top of the block, with names that tell the cases apart.
- Don't define functions inside other functions. Put a spec's own helpers at the top level of the spec file, and the shared ones in `common/e2e.common.ts`.

> [!TIP]
> The suite is a good map of what the framework does: filters, relations, multi-service reads, permissions, local logins, Okta logins and token renewal all have tests in the numbered spec files.

The Okta logins use the `authMock` API of the reference app (`apps/test/src/api/authMock`, port 2091) instead of Okta. It has no login page - the user is picked by the `login_hint` query param, and its tokens are signed with the client secret. Its users are in its own SQLite database: `admin@node-c.com` and `user0@node-c.com` are seeded by `apps/test/src/data/authMock/seeds/common/1795510000001-initialData.ts`, and the users that exist only in Okta by the seeds after it. The token responses of some of those users are changed by `DomainAuthMockOAuth2Service.tokenResponseOverrides` (no access, refresh or id token, another audience, a 2-second lifetime). Like Okta, the mock puts the user's name into the id token only when the login asks for the `profile` scope. Its token settings are in `config.domain.authMock`. It stores the authorization codes that it issues in Valkey, through the `cacheAuthMock` data module, with a 10-minute TTL. The token endpoint deletes a code when it reads it, so a code works only once. The `cacheAuthMock` module needs the `DATA_CACHE_AUTH_MOCK_*` environment variables.

The TOTP logins use the same `authMock` API as the user's authenticator app (`DomainAuthMockTOTPService`). `POST /totp/enrollments` takes the otpauth URI that the SSO app returns when a TOTP enrollment starts, and `POST /totp/codes` returns the current code of an enrolled account. The codes endpoint also takes `offsetSteps` (codes of earlier or later time steps) and `timeInSeconds` (the codes at a fixed time). The enrollments are stored in Valkey by the `cacheAuthMock` data module, with the account name as the key, so the mock keeps no state in memory. The mock generates the codes with `IAMMFATOTPService.generateCode`, the same method the IAM domain checks them with. The first test of `13.delegated.totpLogin` checks that method against the test vectors of RFC 6238, so the two sides can't share a bug unnoticed.

A code is only valid during its 30-second time step (and one step before and after), so call `waitForFreshTOTPStep()` before a test that depends on the exact step of a code. A code is also only accepted if it's newer than the last accepted one, so a second successful code login in the same time step needs the code of the next step (`offsetSteps: 1`). `waitForFreshTOTPStep()` waits for up to 6 seconds, so the tests that call it need a longer timeout than vitest's default 5 seconds. Every TOTP completion step uses up the cache entry of its initiation step, so each completion attempt needs a new `initiateTOTPLogin` call. Until the enrollment is confirmed, every initiation step also generates a new secret, so its otpauth URI has to be registered with the auth mock again.

The `authMock` API also stands in for a NodeC provider app that answers wrongly. `PUT /nodeC/users/tokens` answers a renewal with `{}`, without new tokens (`DomainAuthMockNodeCService`). The federated app's `userLocalRenewalWithoutTokens` consumer renews through it, and `10.federated.loginAndDelegatedParity` checks that the renewal then fails with 401 and deletes the stored refresh token. The consumer is registered only in the federated token manager, because a renewal finds its consumer by the `authService` name in the forged tokens. `POST /nodeC/users/auth` returns signed tokens whose id token omits `data.user`. The federated app's `userLocalWithoutUserData` consumer logs in through it, and `10.federated.loginAndDelegatedParity` checks that the login fails with `Authentication failed.`. The same spec file also initiates an Okta login through the federated app's `oktaNoRedirect` consumer, which omits `redirectUri` so that the SSO app supplies its own registered redirect URI. In addition, `authMock` serves `GET /health` with an `x-service-name` header and returns 503 when `fail=true`, which the SSO app's API-key `GET /health/upstream` route calls to verify `returnFullResponse: true` and `throwOnError: true`, and `GET /users`, which exposes its SQLite `users` entity anonymously so that `01.admin.loginAndSingleServiceFind` verifies the unsupported `$contains` error for SQLite.

### Forged tokens

`signTestToken(payload, secret)` signs an HS256 token, so that the expiry and the content of a token can be chosen freely - for example an expired access token with a valid refresh token, or a token with an external token that has another issuer. The secrets come from `apps/test/envFiles/.endToEndTests.env` through `readEndToEndTestsEnv()`. Use user ids that don't belong to any user when the tokens of the seeded users have to stay untouched.

### Startup variants

`runStartupVariant(scriptName, env, timeout)` runs one of the scripts in `apps/test/test/e2e/scripts` (built to `apps/test/dist/e2eScripts` by `tsconfig.scripts.json`) as a separate process and returns its exit code and output. The scripts start the framework with configs that the running apps can't have: data modules and Redis stores without a server, unsupported database types, apps without an API config or listener, and API modules with incomplete authorization services. Some variants also test framework behavior that no API of the running apps reaches. For example, `typeORMDeprecatedEntityName` loads an entity schema whose export name has the deprecated `Entity` ending, and `clickHouseDatetimes` writes and reads ClickHouse `DateTime` values that a client can't send, because the API can't let users write their own login logs. The cases are in `00.general.e2e.spec.ts`.

- The process gets `NODE_V8_COVERAGE` from `runStartupVariant`, so its coverage is part of the report. V8 writes the coverage only when the process exits on its own - a script that has to be killed (for example one that keeps reconnecting) writes none.
- Each script picks its variant from an env var (`APP_VARIANT`, `DATA_MODULE_VARIANT`, `REDIS_STORE_VARIANT`) and throws for an unknown one.
- The connection settings come from env vars as well, since they can't be set in the scripts' common configs.

---

Previous: [Federated login](../Recipes/federated-login.md) · Next: [FAQ](../faq.md)
