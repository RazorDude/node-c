# 1.0.0-beta10
- Common
  - Vulnerability fixes, based on npm audit.
  - BREAKING: All packages and apps require Node.js 26.1.0 or later, because they generate their UUIDs with `node:crypto` (including `randomUUIDv7`) instead of the `uuid` package.
  - BREAKING: The base classes inject the `ConfigProviderService`, the `LoggerService` and the module name as `@Inject` properties, so the subclass constructors no longer take them. Provide these classes with `useClass`, because Nest doesn't inject properties into instances made with `new` or in a `useFactory`. The new constructors are:
    - `@node-c/core`: `DataEntityService(entityName)` and `DomainEntityService(dataEntityService, defaultMethods?, additionalDataEntityServices?, defaultAdditionalDataEntityServicesOptions?)`.
    - `@node-c/data-rdb`, `@node-c/data-typeorm` and `@node-c/data-clickhouse`: the entity services take `(repository, schema)`, and `SQLQueryBuilderService` takes `(dbConfigPath)`.
    - `@node-c/data-redis`: `RedisEntityService(repository)`, `RedisEntityRepositoryService(schema, store)` and `RedisStoreService(client)`.
    - `@node-c/api-rest`: `RESTAPIEntityController(domainEntityService, dtos, reflector, defaultRouteMethods?)`.
    - `@node-c/domain-iam` and `@node-c/domain-iam-okta`: the authentication services take `(serviceName)`, the local user services take `(serviceName, mfaServices?)`, `IAMAuthorizationService` takes `(tokenManager?)`, `IAMTokenManagerService` takes `(authServices, domainTokensEntityService?)` and `IAMAuthenticationManagerService` takes `(authServices, dataUsersAuthCacheService?, domainUsersEntityService?, tokenManager?)`. Their module must provide the `DOMAIN_MODULE_NAME` token.
  - The coverage thresholds are 98% (statements), 94% (branches), 96% (functions) and 98% (lines), and the exclude of `generateDatasourceFiles.ts` works again.
  - Removed the TODO comments from the code. The future work they described is in `tmp/todo.md`.
- `apps/first-steps`
  - The app uses Express 5, and its entity schema is now `DataDBTaskEntitySchema`.
- `apps/test`
  - BREAKING: The consumer auth services use the auth type of the provider's service (`okta`, `passthrough`), so that API clients never see "consumer". Their classes and folders keep the `Consumer` names.
  - BREAKING: Renamed the environment variables of the consumers, which no longer contain `CONSUMER`:
    - `DOMAIN_COURSE_PLATFORM_FEDERATED_OKTA_CONSUMER_API_*` is now `DOMAIN_COURSE_PLATFORM_FEDERATED_OKTA_API_*`.
    - `DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_CONSUMER_API_*` is now `DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_API_*`.
    - `DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_GET_CONSUMER_API_*` is now `DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_GET_API_*`.
    - `DOMAIN_COURSE_PLATFORM_STANDALONE_PASSTHROUGH_CONSUMER_*` is now `DOMAIN_COURSE_PLATFORM_STANDALONE_PASSTHROUGH_*`.
  - The auth service name constants name their domain (`DOMAIN_COURSE_PLATFORM_FEDERATED_AUTH_*` and `DOMAIN_COURSE_PLATFORM_STANDALONE_AUTH_*`).
  - New environment variables: `DOMAIN_IAM_JWT_ID_SECRET`, `DOMAIN_COURSE_PLATFORM_{FEDERATED,STANDALONE}_JWT_ID_SECRET`, `DOMAIN_COURSE_PLATFORM_STANDALONE_PASSTHROUGH_PROVIDER_JWT_{ACCESS,ID}_SECRET`, `DATA_CACHE_CLUSTER*`, `DATA_CACHE_SENTINEL*`, `DATA_CACHE_AUTH_MOCK_*` and `DATA_DB_POSTGRES_*`.
  - Added the `cacheCluster`, `cacheClusterHashmap`, `cacheSentinel`, `cacheSentinelHashmap` and `cacheSentinelReplica` data modules, which run the courses cache on a Valkey cluster and a Valkey Sentinel setup.
  - Added the `dbPostgres` data module, with the new `pg` dependency. The delegated API serves its course tags at `/courseTags`.
  - Added the `cacheAuthMock` data module, so that the auth mock keeps no state in memory. The auth mock's token endpoint accepts the `refresh_token` grant.
  - The auth mock has a new route, `PUT /nodeC/users/tokens`, which answers a renewal without new tokens. The federated token manager has a `userLocalRenewalWithoutTokens` consumer that renews through it.
  - Added the `courseBookmarks` and `courseLibrary` Redis entities to the `cacheHashmap` data module.
  - Creating a course through the delegated domain also creates its new lessons, in the same transaction.
  - `DataDBUserSubscriber` hashes `plainTextPassword` with the HMAC settings of the new `passwordHashing` config of the `db` data module.
  - The SSO app has a new API key route, `PUT /users/tokens`, which renews the SSO app's own tokens together with the external tokens inside them (such as Okta's). Its body is `{ accessToken, refreshToken }`.
  - The federated consumers renew their tokens through `PUT /users/tokens` and use the SSO app's renewed tokens as their own, so both apps store the same tokens. This covers both the Okta and the password logins, and the end-to-end env file now has the API key of the federated `userLocal` consumer. The federated Okta consumer verifies Okta's token on each request. The standalone passthrough consumer renews an expired SSO token through the same route.
  - The federated domain accepts the tokens with the SSO app's audience (`jwtAcceptedAudiences`).
  - The Postgres entities extend the new `DBPostgresEntitySchema` base columns, which use `timestamptz` dates.
  - BREAKING: The Redis entities of `cacheBase` no longer have a `deletedAt` column.
  - The entity schema constants end with `EntitySchema` (for example `DataDBLessonEntitySchema`).
  - The app uses Express 5.
  - Added many e2e tests and startup variants, which bring the coverage close to 100%. Each spec has one `describe` block, the specs clean up the values that they write to the stores, and the teardown stops the apps on ports 2061 and 2051 again.
- `packages/api-common`
  - New package with the API code that the HTTP and REST packages share: the DTOs and their types, `UpdatableValidationPipe`, `@RewriteValidationOptions`, the DTO transformers, `APIEntityBase`, the access control decorators and `APIAccessControlBase`.
  - Added `APIAuthorizationService`, which checks the bearer tokens, loads the user and returns the renewed tokens. The HTTP authorization middleware uses it.
  - Fixed `UpdatableValidationPipe`, which changed the options of the shared pipe, so that concurrent requests could validate with each other's options. Its options default to `{ whitelist: true }`.
  - BREAKING: The values of `APIEntityDtos` are DTO classes, instead of instance types.
  - BREAKING: `dtoTransformBoolean` returns `undefined` for a missing value, instead of `false`, so that the domain and data layers apply their own defaults.
  - BREAKING: `DeleteDto` and `UpdateDto` require `filters`.
- `packages/api-http`
  - BREAKING: The package uses Express 5. Its body parsers leave `req.body` undefined for a request without a body, instead of setting it to `{}`.
  - BREAKING: `HTTPAPIModule` no longer registers a global `ValidationPipe`. A controller that doesn't extend `RESTAPIEntityController` must add `@UsePipes(UpdatableValidationPipe)` itself.
  - BREAKING: `HTTPAuthorizationMiddleware` authorizes bearer tokens through `APIAuthorizationService` and has no constructor parameters. Removed its `getUser` and `setRefreshedTokens` methods and its `User` type parameter.
  - BREAKING: The access control decorators and the `API_MODULE_AUTHORIZATION_SERVICE` token moved to `@node-c/api-common`, where `AUTHORIZATION_MIDDLEWARE_AUTHENTICATION_MANAGER_SERVICE` is now `API_MODULE_AUTHENTICATION_MANAGER_SERVICE`. Removed the unused `AUTHORIZATION_INTERCEPTOR`, `ERROR_INTERCEPTOR` and `HTTP_EXCEPTION_FILTER` constants.
  - `HTTPAPIModule` sets up Express (the extended query parser, the new `HTTPQueryMiddleware` and the new `HTTPClientErrorListener`), instead of `NodeCApp`.
  - The authorization middleware stores the user's id in `req.locals.userId`, and the access control interceptor filters a copy of the response data.
- `packages/api-rest`
  - BREAKING: Removed `RESTAPIEntityControllerWithoutDto`, so `RESTAPIEntityController` is the only controller. A disabled route now returns 404 before it validates the input.
  - BREAKING: The routes take the request after the body or the query, and pass the private options (`requestId`, `userId` and `source`) to the domain service. A route override must pass `req` on to `super`.
  - BREAKING: The DTOs and the validation moved to `@node-c/api-common`. `checkRoute`, `inUseDefaultRoutes` and `allDefaultRoutes` are now `checkMethod`, `inUseDefaultMethods` and `allDefaultMethods`. Removed `refreshDefaultRoutes` and `DefaultDomainEntityService`.
- `packages/core`
  - BREAKING: `httpRequest` uses `fetch` instead of axios. The `requestInit` option replaces `axiosConfig`, headers are strings only, JSON bodies need `isJSON`, and non-JSON responses come back as text.
  - The config provider parses the env files with `parseEnv` of `node:util`, instead of `dotenv`.
  - BREAKING: The CRUD methods of `DataEntityService` are abstract, and the class has the new abstract `transaction`, `getPrimaryKeys` and `getColumnNames` methods. `ProcessObjectAllowedFieldsOptions` no longer has `allowedFields`.
  - BREAKING: The IAM domain config requires `jwtIdSecret` (`DOMAIN_<MODULE>_JWT_ID_SECRET`).
  - BREAKING: `methodArgs` and `optionsArgIndex` of `DomainRunMethodInAdditionalServicesOptions` are required.
  - Added the IAM config options `purgeOldFromData`, `jwtAudience`, `jwtAcceptedAudiences`, `providerJwtAccessSecret` and `providerJwtIdSecret`.
  - Added `DomainActionSource`, `DomainBasePrivateOptions` (`userId`, `source` and `requestId`), `LoggerService.getRequestId`, `DomainEntityService.omitUnrequestedOriginalItems` and the `isGenericObject` util.
  - `NodeCApp.start` takes dynamic modules too, and closes the apps that it has already started when the startup fails.
  - DEPRECATED: `loadDynamicModules` still loads the exports whose names end with `Entity`, but it logs a warning. Rename them to `*EntitySchema`.
  - The constants moved out of the definitions files, into `configProvider.constants.ts` and `domain.entity.service.constants.ts`, and keep their export names.
  - `DomainEntityService` no longer deep-clones the arguments for its additional services, and `processObjectAllowedFields` returns an array for an array.
  - The request ids are v7 UUIDs.
- `packages/data-clickhouse`
  - BREAKING: `ClickHouseDBEntitySchemaColumnType.UUID` is replaced by `UUIDV4` and `UUIDV7`.
  - Removed the `forwardRef` between the repository and the entity manager, with the new `ClickHouseConnectionService`. The repository module provides the `RDB_ENTITY_MANAGER` token.
  - `save` returns the inserted rows, formats the `DateTime` values, sets the `isCreationDate` columns and generates the UUIDs of `generated` columns.
  - Fixed `getPrimaryKeys`, which returned `undefined`.
- `packages/data-rdb`
  - BREAKING: `RDBEntityService` is abstract, and its subclasses implement `processDBError`. Its `handledErrorCodes` moved to `TypeORMDBEntityService`.
  - BREAKING: `RDBEntityService` injects the entity manager from the new `RDB_ENTITY_MANAGER` token, and `RDBRepository` no longer has `manager`.
  - BREAKING: Removed the protected `buildUpdateQuery`, `getEmptyUpdateResult` and `getUnchangedItemsUpdateResult` methods. `executeUpdate` takes the data to update.
  - Added `transaction`, `getPrimaryKeys` and `getColumnNames` to `RDBEntityService`.
  - `update` with `returnData` reads the updated rows again by their primary keys, and `find` accepts `findAll` only as a boolean.
  - Fixed `delete` with relation filters, which returned `originalItems` without `returnOriginalItems`.
- `packages/data-redis`
  - BREAKING: The names follow the data layer naming. `RedisModule` is now `RedisEntityModule`, `RedisRepositoryModule` is `RedisEntityRepositoryModule`, `RedisRepositoryService` is `RedisEntityRepositoryService`, the `RepositoryFind*` types are `EntityRepositoryFind*` and `REDIS_REPOSITORY_SCHEMA` is `REDIS_ENTITY_REPOSITORY_SCHEMA`.
  - BREAKING: `isArray` entities save and delete single inner items, which they match by their `isInnerPrimary` columns. These columns are now required, and the `experimentalDeletionEnabled` flag is removed.
  - BREAKING: Removed `SaveOptionsOnConflict` (use `DataSaveOnConflict`), the `isDeletionDate` column flag and the `flattenArray` option of `getValuesFromResults`, and `validateItems` is now `validateItem`.
  - BREAKING: `RedisEntityService` no longer takes the store, and `RedisEntityRepositoryModule` no longer exports `RedisStoreService`.
  - Added transactions to the store, the repository and the entity service. A transaction reads its own writes.
  - Added the `uuidv7` column type, and support for the `isCreationDate` and `isUpdateDate` columns.
  - In cluster mode, the scans run on all master nodes, and the transactions run one `MULTI` block per hash slot.
  - With `useHashmap`, the TTLs apply to each field with `HEXPIRE` (Redis 7.4+, Valkey 9.0+).
  - Fixed the pagination and the `totalCount` of `find`, `findAll` without filters, which also matched other store keys with the same prefix, the top-level `onConflict: doNothing`, which overwrote the entry, and the unchecked `EXEC` results.
  - The store logs the errors of a sentinel client with their message and stack.
- `packages/data-typeorm`
  - `TypeORMDBEntityService` maps the MySQL, SQLite and Postgres errors to 400 errors, and the Postgres unique error names its column.
  - The repository module provides the `RDB_ENTITY_MANAGER` token.
- `packages/domain-iam`
  - BREAKING: `IAMAuthenticationService`, `IAMMFAService`, `IAMUsersService` and `IAMAuthenticationPassthroughConsumerService` are abstract, instead of having methods that throw "not implemented" errors.
  - BREAKING: The id tokens use the new `jwtIdSecret`. `getPayloadsFromExternalTokens` verifies the provider's tokens with `providerJwtAccessSecret` and `providerJwtIdSecret`, and throws for an invalid id token.
  - BREAKING: `TokenEntity` has a `createdAt` date, so the token entities need a creation date column. The tokens domain service of an IAM module must enable `find`.
  - BREAKING: Changed protected methods. `checkAccessTokenExistsLocally` is now `checkTokenExistsLocally`, and `decodeAccessToken`, `getUserFilterLogSuffix` and `getUserSecretFields` are removed. The protected methods read the module config and the auth service (`getAuthService(authType)`) themselves, instead of taking them as arguments, and `verify` takes only the token and the secret.
  - BREAKING: `TokenManagerCreateData` requires `type`, the options of `verifyAccessToken` are required, and `checkAccess` no longer takes `logger`.
  - Added the `purgeOldFromData` option, which allows several sessions per user when it is `false`. The default `true` keeps one session per user.
  - Added the renewal of external tokens. `IAMAuthenticationOAuth2Service` implements `refreshExternalAccessToken`, provider apps serve their consumers with `IAMAuthenticationManagerService.renewTokens`, and consumers verify the provider's token with `IAMAuthenticationConsumerService.verifyExternalAccessToken`. A consumer that uses the provider's tokens as its own (`useReturnedTokensAsLocal`) sends them to the provider when either they or the external tokens inside them expire, and stores the renewed ones as they are. A passthrough consumer signs new tokens around the provider's renewed ones. A failed renewal deletes the stored tokens.
  - BREAKING: The tokens have an `aud` claim, which is the module's `jwtAudience` (by default its name). `verify` accepts only that audience and the ones in `jwtAcceptedAudiences`, so tokens from before the update are refused.
  - BREAKING: The access and refresh tokens carry the name of the auth service that issued them in `authService`, which replaces `externalTokenAuthService` and is set without an external token too. A consumer renews a provider's token through its auth service with the same name.
  - Added `IAMAuthenticationManagerService.getAuthorizedUser` and `IAMAuthorizationService.filterOutputData`.
  - Fixed the renewals. The new access token no longer grows with the id token's content, it carries the new refresh token, and an invalid refresh token stops an external renewal.
  - Fixed a renewal in the same second as the login, which signed tokens identical to the replaced ones and then deleted them from the token store as replaced. Each token now has a unique `jti` claim (a v7 UUID).
  - `IAMAuthorizationService.authorizeBearer` logs a failed token check, and `IAMTokenManagerService` a failed provider renewal, with the error's message and stack, which plain JavaScript errors used to lose.
  - `IAMAuthenticationConsumerService.refreshExternalAccessToken` refuses a provider's reply without a new access token and a new refresh token. The renewal then fails and deletes the stored tokens, instead of signing the old external refresh token in as the consumer's own.
  - Fixed the token store check, which accepted any stored token of the user, the lookup of the user's last id token, and `verifyToken` with a secret in ESM.
- `packages/domain-iam-okta`
  - `IAMAuthenticationOktaService.refreshExternalAccessToken` renews Okta's tokens, instead of throwing a "not implemented" error.

# 1.0.0-beta9
- Common
  - BREAKING: Moved to ESM in praparation for TypeScript 7.
  - BREAKING: Upgraded to TypeScript 7.
  - BREAKING: Removed of most barrel files. The only ones left are because the folder contents are imported as *, and in these places, they have been renamed to not be "index.ts".
  - Dependecy vulnerability fixes.
  - End-to-end test fixes & more end-to-end tests.
  - Upgrade to vitest v4.
  - Removal of istanbuljs, as it doesn't work with TypeScript 7. Switched to v8 coverage instead.
  - Cleanup of old, unused unit tests.
  - Added documentation, as well as ai-generated ai guides for building apps based on the framework. Note: contributing should still be human based.
  - Added a VitePress site for the documentation (`npm run docs:dev`).
  - Migrated linting & formatting from eslint & prettier ot oxlint & oxfmt.
  - BREAKING: Upgraded to TypeORM 1 (`typeorm@^1.1.3`, `mysql2@^3.15.3`). See the migration guide.
  - Overeall refactoring to lower cyclomatic complexity to <= 15.
- `apps/first-steps`
  - New package - a minimal SQLite-based app npbuilt in the First steps tutorial.
  - Uses `better-sqlite3` instead of `sqlite3`, as TypeORM 1 dropped the `sqlite3` driver.
- `apps/test`
  - The package now uses `@node-c/nestjs-pino`.
  - Added the `authMock` API - a mock of Okta's authorization and token endpoints, used by the SSO app's Okta logins in the e2e tests, and of a TOTP authenticator app, used by the TOTP MFA tests.
  - Added e2e tests for the federated and standalone APIs, and for the Okta login.
  - The IAM domain uses TOTP as the MFA of the user & password (userLocal) login. The enrollment is part of the login: the initiation step of a user without TOTP returns the otpauth URI, and the completion step with a code confirms it and returns the recovery codes. Requires the new `DOMAIN_IAM_MFA_TOTP_SECRET_ENCRYPTION_KEY` and `DOMAIN_IAM_MFA_TOTP_RECOVERY_CODE_HASHING_SECRET` environment variables.
  - The standalone domain uses TOTP too, with its own settings and its own enrollments, and the federated API passes the MFA fields on to the SSO app. Requires the new `DOMAIN_COURSE_PLATFORM_STANDALONE_MFA_TOTP_SECRET_ENCRYPTION_KEY` and `DOMAIN_COURSE_PLATFORM_STANDALONE_MFA_TOTP_RECOVERY_CODE_HASHING_SECRET` environment variables.
  - Added e2e tests for the TOTP enrollment and login, including the standalone and federated logins.
  - Added `envFiles/.template.env`, which lists all environment variables of the app.
  - The users data service no longer saves the assigned roles itself, since the RDB entity service does it.
- `packages/api-http`
  - The authorization, authentication manager and token manager providers of the HTTP API modules are now optional, so that an API module with only anonymous routes needs no IAM setup.
- `packages/api-rest`
  - BREAKING: The BaseDto is no longer generic.
  - Added boolean string transforms everywhere possible in the DTOs, so that more options can be passed through the various app layers as query params.
  - Added a new dto util for transforming records to maps.
  - BREAKING: Fixed the typos where we had "Controler" instead of "Controller".
  - Fixed the validation of the optionsOverridesByService object by introducing the processNestedValidations method - custom validation processor for nested records - to all endpoint handlers.
  - BREAKING: The RESTAPIEntityController now requires the injection of Reflector in its constructor.
  - Added a custom ValidationPipe which allows ovveriding per-class whitelisting.
  - Re-did the DTOs so that they include proper optionsOverridesByService with validation.
  - Fixed the issue where the id param is not parsed properly due to a typo.
  - Added extended DTOs for find and findOne with saveAdditionalResultsInFirstService support.
  - Added the `returnOriginalItems` option to the base update DTO.
  - Updated how the RESTEntityController processes defaultRoutes and their DTOs so that routes with DTOs aren't autmatically added when the defaultRoutes array has been provided.
  - Better error messages for the non-enabled default routes.
- `packages/core`
  - Changed how the LoggerModule accepts pinoParams - it now expects the full params object, rather than merging it with the default params. If default params are expected, then the merge should be done by the user, prior to passing the pinoParams to the module's register method.
  - Vendored in nestjs-pino due to its lack of ESM support.
  - Fixed the saveAdditionalResultsInFirstService functionality in the DomainEntityService.find and DomainEntityService.findOne methods for cases where the first service is different than the main dataEntityService.
  - BREAKING: Moved DataCountOptions, DataFindOneOptions and DataFindOptions's withDeleted property to the privateOptions, along with DataFindOptions's getTotalCount property.
  - Fixed the DomainEntityService.runMethodInAdditionalServices functionality where optionsOverridesPerService can override base options filters. Instead, these are now merged with a global '$and' and not overwritten.
  - Added better error handling for HTTP client errors that don't reach any middleware.
  - Fixed the issue in getNested where deeply nested arrays aren't parse properly.
  - Added `RDBType.SQLite`.
  - Added `typeORMTypesByRDBType` - the TypeORM driver types for the `RDBType` values that differ from them (`aurora` → `mysql`, `sqlite` → `better-sqlite3`). Used for the generated ormconfig and datasource files.
  - The default pino params now create the `logs` folder if it doesn't exist, instead of crashing at startup.
  - Fixed `httpRequest` throwing on error responses - axios threw for every non-2xx status, so `hasError` and `throwOnError` were never used. It now returns the error responses (`validateStatus` can still be overridden through `axiosConfig`).
- `packages/data-clickhouse`
  - SQL injection prevention fixes to the query builder.
- `packages/data-rdb`
  - The `create`, `bulkCreate` and `update` methods of the `RDBEntityService` now save the entity's many-to-many fields themselves, in a transaction together with the columns. The junction tables are read from the TypeORM metadata. Updates can have only many-to-many fields. If the same pair is both added and removed in one call, it's only removed.
  - BREAKING: `processManyToMany` requires a `transactionManager`, its column settings require a `targetColumnName`, and its `extraColumns` option is removed. It now works for more than one entity item at a time.
  - Multiple fixes for the SQLQueryBuilder's parseRelations allowed include method.
  - Fixed the error handling, so that error 400 is now thrown for handled error codes.
  - Fixed the SQLQueryBuilder's parseFilters method - it now appends the entity name and the filter level to the param name, so that relation fields that have the same name as the parent are not having their values replaced.
  - Also, in addition to the above, fixed the parsing of top-level $and and $or filters with a major rewrite of the filter building functionality.
  - On top of that, added several checks for disallowed filter combinations, so that properly handled errors are thrown instead of SQL ones.
  - On top of the top of that (:D), added a configurable maxDepth with a default of 10.
  - Fixed the parseSelect and parseOrderBy method, so that they have the full functionality of working with nested releations.
  - Fixed the update and delete methods for the cases where filters by relations are added.
  - Added SQLite support (except for the `$contains` operator). `SQLITE_CONSTRAINT` errors (including the `SQLITE_CONSTRAINT_CHECK`, `_FOREIGNKEY`, `_NOTNULL`, `_PRIMARYKEY` and `_UNIQUE` extended codes reported by `better-sqlite3`) are now handled as 400 errors.
- `packages/data-redis`
  - Fixed the RedisEntityService's find method by fixing the repository's find and store's scan methods for the cases without filters.
  - Added the LoggerService as a dependency of the RedisRepositoryService and the RedisStoreService.
  - Added sorting to the RedisEntityService.find method when findAll=true.
- `packages/data-typeorm`
  - BREAKING: Upgraded to TypeORM 1. `RDBType.SQLite` connections now use the `better-sqlite3` driver.
- `packages/domain-iam`
  - Added the TOTP MFA (`IAMMFATOTPService`), with the enrollment as part of the userLocal login.
  - The MFA services only process the user data they receive, and return the changes to it as `userDataToUpdate`. The authentication manager saves them through its users domain service, and removes the secret user fields that the authentication services list in `getUserSecretFields` from the users it returns.
  - Fixed the default access token lifetime - without `accessTokenExpiryTimeInMinutes`, access tokens now expire after 24 hours, instead of 24 minutes.
  - Fixed the logins through consumer services with `useReturnedTokensAsLocal` (e.g. federated logins) - they failed when the provider didn't return a `refreshTokenExpiresIn`. The external refresh token is now always added to the local refresh token, and the default lifetime is used when the provider doesn't return one.
  - Fixed the token lifetimes from external providers. The `accessTokenExpiresIn` and `refreshTokenExpiresIn` step results (e.g. the OAuth2 `expires_in`) and the passthrough `externalAccessTokenExpiresIn` and `externalRefreshTokenExpiresIn` are in seconds, and were used as minutes - a one-hour Okta token resulted in a 60-hour local token.
  - Fixed the tokens' store TTLs - they were calculated in minutes, but the store uses seconds, so the stored tokens were removed 60 times too early (e.g. after 24 minutes, instead of 24 hours).
  - Fix for the permissions system check, so that the proper error is thrown when overriding non-array input values.
  - Fix for the matchInputValues method, so that the valuesToSet variable is declared correctly for each valuePath.
- `packages/nestjs-pino`
  - New package, identical copy of nestjs-pino, but with an ESM build.

# 1.0.0-beta8

- Common
  - Removed NestJS CLI as a dev depdendency - it's not used and it has unaddressed vulnerabilities.
  - Commnets fixes accross the board, so that descriptions appear on method and classes.
  - BREAKING: Renamed checkAccessTokenExistanceLocally to checkAccessTokenExistenceLocally.
- `packages/core`
  - Removed excess data from the httpRequest utility's full and error responses.
  - Config changes for allowing the usage of external tokens as local tokens in the domain-iam package.
  - Config changes for setting up the new authentication service for working with other NodeC apps.
  - Changes to the httpRequest utility - new feature for apiKey + apiSecret authorization using an encrypted query & body.
  - External access and refresh token expiry time multiplier config options.
  - Config changes for taking users in authentication steps using the external access token payloads.
  - Config changes for allowing the running of both Bearer-based and ApiKey-based endpoints in the same API.
  - ConfigProviderService - fixed an issue where the loading of env vars from a file overwrites vars that are not present in the file, but are in the template, with "undefined" in the end object.
- `packages/domain-iam`
  - The TTL of access and ID tokens now matches the TTL of refresh tokens, when refresh tokens available.
  - New functionality for allowing the usage of external tokens as local tokens in the domain-iam package.
  - New base authentication service for working with other NodeC apps.
  - New userLocal and oauth2 authentication services for working with other NodeC apps, building on top of the base service.
  - New authentication service for direct passthrough, so that the user can be found and their tokens can be issued.
  - BREAKING: Cleanup of unsued inheritance and dependencies in the AuthorizationService.
  - BREAKING: AuthenticationService.getUserCreateAccessTokenConfig is now AuthenticationService.getUserAuthenticationConfig.
  - External access and refresh token expiry time multiplier implementation.
  - Functionality for taking users in authentication steps using the external access token payloads in the UserManager service.
  - BREAKING: AUTHENTICATION_MIDDLEWARE_USERS_SERVICE is now AUTHORIZATION_MIDDLEWARE_USERS_SERVICE.
  - BREAKING: AUTHORIZATION_MIDDLEWARE_USERS_SERVICE is now expected to be added as a provider in the HTTP API Modules and doesn't get used as the injection token for the IAMUserManagerService.
  - BREAKING: UserManager's dependencies have been rearranged to allow for usage in a module where there's no user management, token management and module config necessary.
  - BREAKING: UserManager.createAccessToken is now UserManager.authenticate.
  - BREAKING: Moved UserManager.getUserWithPermissionsData to the newly-restored Users service.
  - BREAKING: UserManager is now AuthenticationManager.
  - BREAKING: reordered TokenManager's depdencies to allow for the service's usage in setups where Node-C isn't used for entity management.
  - BREAKING: Renamed AuthorizationPoints to Permissions.
  - BREAKING: Added the IAM prefix to the authorization definitions.
- `packages/api-http`
  - Better status codes for unauthorized vs forbidden.
  - Updates to the ApiKey authorization signatureContent assignment, mirroring the changes in the core package and widening the suppport for different kinds of bodies.
  - Changes to the API key authorization in the authorization middleware and the accessControl interceptor to allow running both Bearer-based and ApiKey-based endpoints in the same API.
  - Error handling improvements.
- `apps/test`
  - Changes to test the above.
  - Renamed userTypes to roles and authorizationPoints to permissions.
  - Naming convention unification across the board.

# 1.0.0-beta7

- Common
  - WIP: Testing improvements - proper nyc setup w/ coverage reports.
- `packages/domain-iam`
  - Fixed the auth cache in the UserManager.

# 1.0.0-beta6

- `packages/core`
  - DomainEntityService: Fixed the passing of privateOptions to the entityService methods in the bulkCreate and create methods.
  - Fixed the refreshTokenExpiryTimeInHours parameter in the domain-iam config, as it was added as refreshTokenExpiryTimeInMinutes.
- `packages/data-rdb`
  - Fix for the SQLQueryBuilder's parseRelations allowed include method.
- `packages/data-redis`
  - TTL option in the EntityService.
- `packages/domain-iam`
  - Fixed the TTL of the tokens in the auth cache.
  - Fixing the usage of refreshTokenExpiryTimeInHours across the board - it used to incorrectly be refreshTokenExpiryTimeInMinutes.
  - Updated the access token validation logic so that it allows for the renewal of an expired access token, even if it doesn't exist in the auth cache, as long as it has a refresh token.

# 1.0.0-beta5

- `packages/core`
  - More options for validating access and id tokens.
  - IDToken hotfix.
- `packages/domain-iam`
  - More options for validating access and id tokens.
  - IDToken hotfix.
- `packages/api-http`
  - More options for validating access and id tokens.
  - IDToken hotfix.
- `apps/test`
  - Changes to test the above.

# 1.0.0-beta4

- `packages/domain-iam`
  - AccessToken and idToken hotfix.
- `packages/api-http`
  - AccessToken and idToken hotfix.

# 1.0.0-beta3

- `packages/domain-iam`
  - BREAKING: Switched from encoding user data in the local accessToken to encoding user data in the new local idToken.
- `packages/api-http`
  - BREAKING: Changes related to the changes in the `packages/domain-iam` package.
- `apps/test`
  - BREAKING: Changes related to the changes in the `packages/domain-iam` and `packages/api-http` packages.


# 1.0.0-beta2

- `packages/data-clickhouse`
  - Fixed the DI for the connection initiation and added more logs.
- `packages/data-redis`
  - Fixed the DI for the connection initiation and added more logs.
- `packages/data-typeorm`
  - Fixed the DI for the connection initiation and added more logs.

# 1.0.0-beta1

- Common
  - BREAKING: Logging via pino.
- `packages/core`
  - New script for generating data source files.
- `packages/data-rdb`
  - Fixed the operator-based filters for fileds, i.e. `{ createdAt: { '$gte': '2020-01-01', '$lte': '2030-01-01' } }`.
- `packages/api-http`
  - AccessControlContext and AccessControlResource decorators & their integration in the HTTPAccessControlInterceptor.
  - HTTPAccessControlInterceptor - removed the injection of the authorizationService, as it's only used statically.
  - HTTPAccessControlInterceptor - fully decoupled from the injection of NodeC dependencies, making them optional via moduleRef, so that the interceptor can be injected into non-NodeC apps safely and without workarounds.
- `apps/test`
  - Updates for testing the changes to the packages for this release.
  - Updates to how data source configs are loaded.
  - Improvements to the tests config & basic tests up to 25% code coverage.

# 1.0.0-beta0

- Common
  - BREAKING: Renamed all "PERSISTANCE" occurrences into DATA - this was unintentionally omitted in v1.0.0-alpha62.
  - BREAKING: Migration to NestJS v11.
  - Security fixes.
  - WIP: logging via pino.
  - Unpublished the old "persistance" packages.
  - Added the src folder to the npm packages for easier debugging.
- `packages/core`
  - Changes needed for OAuth2 in packages/domain-iam.
  - New utility method for making HTTP requests using axios.
  - New utility method for base64UrlEncode-ing strings.
  - Fixed express apps' parsing of queries and made the query properrty mutable.
- `packages/data-rdb`
  - BREAKING: Include from filters is now being whitelisted based on the explicit include for the query.
- `packages/data-redis`
  - Arrays support in the Repository's set method.
- `packages/domain-iam`
  - BREAKING: access and refresh tokens are now saved as arrays based on the user id, and are being searched for based on that + the token itself in the array.
  - BREAKING: removed the user-centric focus in the authentication services and split the flow into "initiate" and "complete".
  - BREAKING: AuthenticationLocal is now AuthenticationUserLocal
  - BREAKING: AuthenticationPoints - renamed "controllerNames" to "resourceContext" and "handlerNames" to "resources".
  - BREAKING: AuthorizationService - completely reworked the checkAccess method so that it encapsulates the logic for finding the authorizationPoint for the given resource and context.
  - BREAKING: AuthorizationService - removed the mapAuthorizationPoints method.
  - BREAKING: TokenManagerService - rearranged the injected dependencies and added a mandatory authServices dependency.
  - BREAKING: TokenManagerService - the service no longer extends the DomainEntityService, but requires it to be injected instead.
  - TokenManagerService - addded external access token verification based on the used authService.
  - BREAKING: UsersService - renamed to UserManagerService, similar to TokenManager.
  - BREAKING: UsersService - the service no longer extends the DomainEntityService, but requires it to be injected instead.
  - Generic MFA service architecture.
  - WIP: local MFA implementation in a separate service.
  - OAuth2.0 and OIDC flows.
- `packages/domain-iam-okta`
  - First working version.
- `packages/api-http`
  - BREAKING: Renamed the Authorization interceptor to the AccessControl interceptor in order to avoid confusion.
  - Refactoring to accommodate the domain-iam package changes.
  - WIP: AccessControlContext and AccessControlResource decorators.

# 1.0.0-alpha64

- `packages/core`
  - The setNested method now creates objects along the path when they are missing.
- `packages/domain-iam`
  - Typo fix in the authorization service.

# 1.0.0-alpha63

- `packages/domain-iam`
  - Typing and typo fixes for the authorization service.

# 1.0.0-alpha62

- Common
  - BREAKING: Renamed all "persistance" packages whose name is confusing, misleading, factually inaccurate and - worst of all - contains a typo. They're now "data" packages.
- `packages/domain-iam`
  - BREAKING: Renamed the authentication middleware into the authorization middleware, as it actually does authorization, not authentication.
  - Moved the authorization of api keys and bearer tokens into the authorization serivce (from the api-http pacakge).
  - Fixed the issue with DomainIAMAuthorizationService.checkAccess in the case where inputFieldData needs to be compared to userFieldData and there is no mutation necessary.
  - WIP - OAuth2.0 and OIDC flows.
- `packages/domain-iam-okta`
  - WIP - First working version.
- `apps/test`
  - Fixes for the breaking changes.

# 1.0.0-alpha61

- `packages/persistance-rdb`
  - Fixed the delete method for services whose entities don't have a deletedColumn.

# 1.0.0-alpha60

- `packages/persistance-rdb`
  - QueryBuilder fix for association fields with aliases.

# 1.0.0-alpha59

- Publishing errror fix.

# 1.0.0-alpha58

- `packages/persistance-rdb`
  - Debug log removal.

# 1.0.0-alpha57

- `packages/persistance-redis`
  - Repository - full support for nested objects and arrays for find operations.
  - Repository - support for nested objects and arrays for delete operations WIP.
  - Repository - big performance optimizations for find queries.
  - EntityService - support for multi-item update.
- `packages/persistance-rdb`
  - Fixed the filtering by multiple operators.

# 1.0.0-alpha56

- `packages/api-rest`
  - Delete DTO - added the missing "returnOriginalItems" property.
- `packages/core`
  - DomainEntityServices.delete - fixed the issue where returnOriginalItems does not pass the "items" arg to the runMethodInAdditionalServices method correctly.
- `packages/persistance-rdb`
  - RDBEntityService - fixed the issue where "in" SQL search is borken.

# 1.0.0-alpha55

- `packages/persistance-redis`
  - BREAKING: entitySchema now has name and storeKey.
  - Repository service - fixes for the individualSearch functionality.
  - Repository service - Fixed an issue with find where incorrect handles are constructed when findAll is enabled.
  - Repository service - general fixes.
  - MAJOR UPDATE: added support for array-based storage.
  - MAJOR UPDATE: added support for array-based storage in nested objects.
- `apps/test`
  - Overall redis entity fixes in accordance with the entity fixes in persistance-redis.
  - Auth fixes in accordance with the redis changes for individualSearch.

# 1.0.0-alpha54

- `packages/core`
  - WIP: support for supplying default options for triggering additional persistance entity services in the domain entity service.
- `packages/persistance-typeorm`
  - Changed how failOnConnectError works - the default retry machisms of the underlying npm packages are only affected when failOnConnectError is set to false.
- `packages/persistance-redis`
  - Changed how failOnConnectError works - the default retry machisms of the underlying npm packages are only affected when failOnConnectError is set to false.
  - MAJOR UPDATE: added support for individualSearch in find (off by default), circumventing the issue with non-deterministic SCAN results.
- `apps/test`
  - Auth updates in accordance with the redis changes for individualSearch.

# 1.0.0-alpha53

- `packages/core`
  - BREAKING: getNested now returns paths and values, rather than just values, allowing for the correct processing of nested array objects.
  - WIP: support for supplying default options for triggering additional persistance entity services in the domain entity service.
- `packages/persistance-clickhouse`
  - Added 2 new column types - Enum and JSON.
  - Added a generic type argument for the entity class to the repository and relevant types.
- `packages/domain-iam`
  - Added support for processing output data, on top of the current input data processing.
- `packages/api-http`
  - Renamed the exceptionFilters folder to just filters.
  - Added output processing functionality to the authorization interceptor.
- `apps/test`
  - Minor e2e test improvements.
  - New migrations so that the permissions system changes can be tested.


# 1.0.0-alpha52

- Everything that was done up until this point :)
