# 1.0.0-beta10
- Common
  - Vulnerability fixes, based on npm audit.
  - BREAKING: Node.js 26.1.0 or later is required, because the UUIDs come from `node:crypto` instead of the `uuid` package.
  - BREAKING: The base classes inject `ConfigProviderService`, `LoggerService` and the module name as `@Inject` properties, so the subclass constructors no longer take them. Provide these classes with `useClass`. The new constructors are:
    - `@node-c/core`: `DataEntityService(entityName)` and `DomainEntityService(dataEntityService, defaultMethods?, additionalDataEntityServices?, defaultAdditionalDataEntityServicesOptions?)`.
    - `@node-c/data-rdb`, `@node-c/data-typeorm` and `@node-c/data-clickhouse`: the entity services take `(repository, schema)`, and `SQLQueryBuilderService` takes `(dbConfigPath)`.
    - `@node-c/data-redis`: `RedisEntityService(repository)`, `RedisEntityRepositoryService(schema, store)` and `RedisStoreService(client)`.
    - `@node-c/api-rest`: `RESTAPIEntityController(domainEntityService, dtos, reflector, defaultRouteMethods?)`.
    - `@node-c/domain-iam` and `@node-c/domain-iam-okta`: the authentication services take `(serviceName)`, the local user services `(serviceName, mfaServices?)`, `IAMAuthorizationService` `(tokenManager?)`, `IAMTokenManagerService` `(externalAuthServices, domainTokensEntityService?)` and `IAMAuthenticationManagerService` `(authServices, dataUsersAuthCacheService?, domainUsersEntityService?, tokenManager?)`. Their module must provide the `DOMAIN_MODULE_NAME` token.
  - The coverage thresholds are 99.69% (statements), 98.58% (branches), 100% (functions) and 99.69% (lines).
  - Moved the TODO comments to `tmp/todo.md`.
- `apps/first-steps`
  - Uses Express 5, and the entity schema is now `DataDBTaskEntitySchema`.
  - The app no longer depends on `cookie-parser`.
- `apps/test`
  - Uses Express 5, and the entity schema constants end with `EntitySchema`.
  - BREAKING: The consumer auth services use the provider's auth type (`okta`, `passthrough`), and the consumer environment variables no longer contain `CONSUMER` (for example `DOMAIN_COURSE_PLATFORM_FEDERATED_OKTA_API_*`).
  - BREAKING: The Redis entities of `cacheBase` no longer have a `deletedAt` column.
  - New environment variables: `DOMAIN_IAM_JWT_ID_SECRET`, `DOMAIN_COURSE_PLATFORM_{FEDERATED,STANDALONE}_JWT_ID_SECRET`, `DOMAIN_COURSE_PLATFORM_STANDALONE_PASSTHROUGH_PROVIDER_JWT_{ACCESS,ID}_SECRET`, `DATA_CACHE_CLUSTER*`, `DATA_CACHE_SENTINEL*`, `DATA_CACHE_AUTH_MOCK_*`, `DATA_CACHE_REDIS_STANDALONE_*` and `DATA_DB_POSTGRES_*`.
  - New data modules: `cacheCluster`, `cacheClusterHashmap`, `cacheSentinel`, `cacheSentinelHashmap` and `cacheSentinelReplica` (Valkey cluster and Sentinel), `dbPostgres` (with the new `pg` dependency), `cacheRedisStandalone` (Redis) and `cacheAuthMock`.
  - The delegated API serves `/tournaments` (Postgres, with `json` and `jsonb` columns, and `GET /tournaments/joined` for the tournaments that a user joined), `/courseTags` (MySQL), `/courseRatings` (MySQL, with a composite primary key and a count route), `/userTournamentsProgress` (Redis, with a count route) and `GET /userLoginLogs/statistics`.
  - The delegated tournaments controller injects the tournaments service by the abstract `BaseDomainCoursePlatformDelegatedTournamentsService` class, which is the service's `injectionToken`.
  - The standalone API imports students at `POST /users/bulk`, with import locks in Redis, and serves `/profileImageUploads`.
  - The SSO app renews its own and the external tokens at `PUT /users/tokens`, and the federated and passthrough consumers renew through it.
  - The Okta logins read the phone number from the userinfo endpoint, and the standalone Okta login creates missing users.
  - The APIs load the user from the database when the stored id token is gone.
  - Creating a course also creates its new lessons, and `DataDBUserSubscriber` hashes passwords with the new `passwordHashing` config.
  - The audit logs store the request id and the deleted courses, and the login logs store the duration and the MFA use.
  - Removed the unused `ttlPerEntity` setting.
  - The courses controller passes the `withDeleted` query value on in the private options. Only the new `CourseSupport` role may send it, because the other course permissions forbid it.
  - Deleting login logs is a soft delete, and the login statistics leave the deleted ones out. Only the admins read them with `withDeleted` and erase them with `softDelete: false`, because the users' own login logs permissions forbid both.
  - Fixed `DataDBUsersService`, which ignored private options such as `withDeleted`.
  - BREAKING: The users entity hides the password and the TOTP fields, and the members entity hides the password, with `select: false`. The users domain services load them with `withHiddenData`, and `DataDBUsersService` no longer has the `withSecretFields` private option.
  - The auth mock's id tokens have the user's name only with the `profile` scope, like Okta's.
  - The count routes of `/courseRatings` and `/userTournamentsProgress` take `findAll` instead of `filters`.
  - The delegated API serves `/userCourseProgress` (Redis cluster, with the `userId` as the hash tag), whose bulk create saves the items of a request in one transaction.
  - The new members API (port 2041 in the e2e tests) logs in the members of the new `members` table, whose primary key is the email, through the new `coursePlatformMembers` IAM domain, which identifies its users by the email. A member can find only their own row.
  - The Postgres tournaments reject a repeated category, and active tournaments that share a category and start at the same time. A trigger raises these unique errors.
  - The SSO app has the `oauth2NoLocalVerification` auth service, whose configuration has the audiences and the issuer of the external access tokens, but no local verification.
  - The app no longer depends on `cookie-parser`.
  - The SSO app's login initiate route no longer passes `step`, so that the e2e tests cover a login without a step, which the IAM authentication manager treats as the initiate step. The federated and standalone login initiate routes still pass `step: Initiate`. The SSO app's Okta completion step returns `valid`, like its initiate step.
  - More e2e tests and startup variants, which bring the coverage close to 100%.
  - The auth mock serves `POST /nodeC/users/auth`, which returns signed tokens whose id token omits the user object for the federated `userLocalWithoutUserData` consumer, and the federated app adds the `oktaNoRedirect` consumer, which initiates Okta logins without a consumer redirect URI.
  - The SSO app serves an API-key `POST /health` route, and the users domain services in `iam` and `coursePlatformStandalone` always query both `cache` and `Main` in `getUserWithPermissionsData`.
  - The auth mock serves `GET /health` with an `x-service-name` header and a `fail=true` option that returns 503, and the SSO app exposes an API-key `GET /health/upstream` route that calls it through `DomainIAMHealthService` with `returnFullResponse: true` and `throwOnError: true`.
  - The delegated courses domain service translates escaped `$relation.field$` filter keys with `getNested` using `removeNestedFieldEscapeSign: false`, and user 2 now has course 2 assigned together with a `courseTags` permission that matches `assignedCourses.courseTypeId`.
  - `DomainCoursePlatformStandaloneAuthenticationManagerService.authenticate` adds the complete-step overload and removes the unreachable fallback throws.
  - The app no longer catches the errors of closing the apps on `SIGINT`, so that such a failure surfaces instead of an exit with status 0.
  - The delegated users controller accepts `withDeleted` and `withDeletedPerRelation`, which only the `CourseSupport` role may pass, and the `authMock` API serves an anonymous `GET /users` route on its SQLite `users` entity.
  - The federated API serves an anonymous `POST /tokens/introspect` route that calls `DomainCoursePlatformFederatedAuthorizationService.authorizeBearer` without options to verify access tokens statelessly.
  - Added the `APINoPort` startup variant in `startWithAppVariant.ts` and `00.general.e2e.spec.ts` to cover an API module configured with a hostname and no port.
  - Updated `DataAuditUserLoginLogsService.getStatistics` to run raw ClickHouse queries through `this.entityManager.query`, and removed non-external authentication services from the `Domain*TokenManagerService` classes.
- `packages/api-common`
  - New package with the API code that the HTTP and REST packages share: the DTOs, `UpdatableValidationPipe`, the DTO transformers, `APIEntityBase`, the access control and the new `APIAuthorizationService`.
  - Fixed `UpdatableValidationPipe`, which let concurrent requests share their options. Its options default to `{ whitelist: true }`.
  - `processNestedValidations` takes an optional `filtersDto`, and validates the `filters` with it in a separate call, with the validation options of that DTO. Its `data` parameter is now typed as `InputData`, and it reads `data.optionsOverridesByService` without an extra object check.
  - BREAKING: The values of `APIEntityDtos` are DTO classes, `dtoTransformBoolean` returns `undefined` for a missing value, and `DeleteDto` and `UpdateDto` require `filters`.
  - BREAKING: Removed `SESSION_COOKIE_NAME` from `Constants`, because the APIs no longer read cookies.
  - BREAKING: `APIEntityBase` requires `defaultMethods` in its constructor. `getResourceData` no longer falls back to `contextClass.name` for an empty string context, and `APIAuthorizationService.authorizeTokens` reads `configProvider.config.api[moduleName]` without defaulting to `{}`.
- `packages/api-http`
  - BREAKING: Uses Express 5, which leaves `req.body` undefined for a request without a body.
  - BREAKING: `HTTPAPIModule` no longer registers a global `ValidationPipe`, so a controller that doesn't extend `RESTAPIEntityController` needs `@UsePipes(UpdatableValidationPipe)`.
  - BREAKING: `HTTPAuthorizationMiddleware` uses `APIAuthorizationService`, and has no constructor parameters, `getUser`, `setRefreshedTokens` or `User` type parameter.
  - BREAKING: The access control decorators and `API_MODULE_AUTHORIZATION_SERVICE` moved to `@node-c/api-common`, where `AUTHORIZATION_MIDDLEWARE_AUTHENTICATION_MANAGER_SERVICE` is now `API_MODULE_AUTHENTICATION_MANAGER_SERVICE`. Removed the unused `AUTHORIZATION_INTERCEPTOR`, `ERROR_INTERCEPTOR` and `HTTP_EXCEPTION_FILTER` constants.
  - BREAKING: Removed the support for session cookies. `HTTPAuthorizationMiddleware` reads the tokens only from the `Authorization` header, and returns renewed tokens only in that header. `HTTPAPIModule` no longer registers `cookie-parser`, the package no longer depends on it, and the middleware no longer has `getBearerTokens`.
  - BREAKING: Removed `cleanUpAxiosError`, because `httpRequest` uses `fetch`. `HTTPErrorInterceptor` and `HttpExceptionFilter` log the error as it is.
  - `HTTPErrorInterceptor` no longer checks whether an `ApplicationError` has `data`, because it always has.
  - `HTTPAPIModule` sets up Express instead of `NodeCApp` and registers `express.text()` for `text/plain` request bodies, the middleware stores the user's id in `req.locals.userId`, and the package exports `ErrorCodes`.
  - `HTTPAuthorizationMiddleware` passes the narrowed API-key header directly to `authorizeApiKey`, and writes renewed tokens directly as `Bearer ${newAccessToken} ${newRefreshToken}`.
- `packages/api-rest`
  - BREAKING: Removed `RESTAPIEntityControllerWithoutDto`. A disabled route returns 404 before it validates the input.
  - BREAKING: The routes take the request after the body or the query and pass the private options to the domain service, so a route override must pass `req` to `super`.
  - BREAKING: The DTOs moved to `@node-c/api-common`. `checkRoute`, `inUseDefaultRoutes` and `allDefaultRoutes` are now `checkMethod`, `inUseDefaultMethods` and `allDefaultMethods`, and `refreshDefaultRoutes` and `DefaultDomainEntityService` are removed.
- `packages/core`
  - BREAKING: `httpRequest` uses `fetch` instead of axios, with `requestInit` instead of `axiosConfig`.
  - BREAKING: The CRUD methods of `DataEntityService` are abstract, with the new abstract `transaction`, `getPrimaryKeys` and `getColumnNames`. `ProcessObjectAllowedFieldsOptions` no longer has `allowedFields`.
  - BREAKING: The IAM config requires `jwtIdSecret`, and `DomainRunMethodInAdditionalServicesOptions` requires `methodArgs` and `optionsArgIndex`.
  - BREAKING: `DataEntityService.count` returns `Promise<number>` instead of `Promise<number | undefined>`.
  - BREAKING: `ApplicationError.data` is required in its type, because the constructor always sets it.
  - BREAKING: `ConfigProviderService.loadConfig` requires `options`, and `LoadConfigOptions.useEnvFile` must be set to `true` or `false`.
  - BREAKING: `getNested`, `setNested` and `parseEscapedFieldName` remove the `$` signs of an escaped name by default. Pass `removeNestedFieldEscapeSign: false` to keep them.
  - Fixed `setNested`, which didn't pass its options on to the items of an array.
  - New IAM config options: `purgeOldFromData`, `jwtAudience`, `jwtAcceptedAudiences`, `providerJwtAccessSecret`, `providerJwtIdSecret` and `oauth2.userInfoUrl`.
  - `DataFindPrivateOptionsBase` and `DataFindOnePrivateOptionsBase` have the new `withHiddenData` option, which asks the data service for the data that its schema hides, such as passwords. `DataCountPrivateOptionsBase`, `DataFindOnePrivateOptionsBase` and `DataFindPrivateOptionsBase` also have the `withDeletedPerRelation` option.
  - BREAKING: `loadDynamicModules` now always returns arrays for `controllers`, `entities`, `modules` and `services` instead of `undefined` for empty categories.
  - Added `DomainActionSource`, `DomainBasePrivateOptions`, `LoggerService.getRequestId`, `DomainEntityService.omitUnrequestedOriginalItems` and `isGenericObject`.
  - DEPRECATED: `loadDynamicModules` warns about the exports that end with `Entity`. Rename them to `*EntitySchema`.
  - `loadDynamicModules` accepts any NestJS injection token as a static `injectionToken`, such as an abstract class, and the token now gives the same instance as the class instead of a second one.
  - The config provider uses `parseEnv` of `node:util` instead of `dotenv`, `NodeCApp.start` takes dynamic modules and closes the started apps when the startup fails, and the request ids are v7 UUIDs.
  - The constants moved to `*.constants.ts` files with the same export names, and `DomainEntityService` no longer deep-clones the arguments of its additional services.
  - Removed unreachable checks for `null` first-service result items, empty options slots, and out-of-bounds `optionsArgIndex` values from `DomainEntityService`.
- `packages/data-clickhouse`
  - BREAKING: `ClickHouseDBEntitySchemaColumnType.UUID` is replaced by `UUIDV4` and `UUIDV7`.
  - BREAKING: The `isCreationDate`, `isDeletionDate` and `isUpdateDate` column options are now `createDate`, `deleteDate` and `updateDate`, the same as in the RDB schemas, so `delete` is a soft delete on an entity with a `deleteDate` column.
  - `delete` works now. `ClickHouseSelectQueryBuilder.softDelete` returns the new `ClickHouseSoftDeleteQueryBuilder`, which runs a lightweight `UPDATE`, and `ClickHouseSelectQueryBuilder.delete` returns the new `ClickHouseDeleteQueryBuilder`, which runs a lightweight `DELETE FROM`. Both extend the new `ClickHouseWriteQueryBuilder`, which extends the new `ClickHouseBaseQueryBuilder`. Both need a `MergeTree` table, and the soft delete also needs the `enable_block_number_column` and `enable_block_offset_column` table settings.
  - The new `ClickHouseConnectionService` removes the `forwardRef` between the repository and the entity manager, and has a `command` method for the statements that return no rows.
  - `save` returns the inserted rows and fills the dates and the generated UUIDs. Added the `nullable` option, the `Double` type and `ClickHouseDBRepository.query`.
  - Fixed `getPrimaryKeys`, which returned `undefined`.
  - `getCount` returns the parsed count of ClickHouse's `select count()` as it is, because that query always returns one row.
  - `select` works now, and the new `addSelect` adds columns to the selection. `ClickHouseSelectQueryBuilder` reads only the selected columns instead of `*`, and every column of the schema by default. The new `select: false` column option leaves a column out of the default selection.
  - Fixed `ClickHouseDBRepository`, which never set its `target`, so a selection got `undefined` as the entity's alias.
  - BREAKING: Removed the duplicate `ClickHouseDBRepository.query` method, and narrowed `ClickHouseDBEntityService.entityManager` to `ClickHouseEntityManager` so that raw ClickHouse queries go through `entityManager.query`.
  - BREAKING: Removed `orWhere` from `ClickHouseBaseQueryBuilder` and `OrmBaseQueryBuilder`.
- `packages/data-rdb`
  - BREAKING: `RDBEntityService` is abstract, its subclasses implement `processDBError`, and its `handledErrorCodes` moved to `TypeORMDBEntityService`. It injects the entity manager from the new `RDB_ENTITY_MANAGER` token, and `RDBRepository` no longer has `manager`.
  - BREAKING: Removed the protected `buildUpdateQuery`, `getEmptyUpdateResult` and `getUnchangedItemsUpdateResult`. `executeUpdate` takes the data to update.
  - Added `transaction`, `getPrimaryKeys` and `getColumnNames`.
  - `find` and `findOne` use the new private option `withHiddenData` of `@node-c/core`, and load the columns that the entity schema hides with `select: false`, such as passwords.
  - BREAKING: `OrmSelectQueryBuilder` has the new abstract `addSelect`, which adds a list of columns to the selection.
  - BREAKING: Without `withHiddenData`, `find` and `findOne` throw an error when the `select` option names a hidden column of the entity or of an included relation, because TypeORM loads a hidden column that a selection names. Before, a client could read a password by selecting it.
  - `SQLQueryBuilderService` has the new public `getRepositoryForEntityPath`, which `getDeletedAtColumnForEntity` uses, and the columns of `RDBRepository.metadata` have `isSelect`.
  - `update` with `returnData` reads the updated rows again, and `find` accepts `findAll` only as a boolean.
  - `count` counts every row when it gets `findAll` instead of filters, like `find`.
  - Fixed `delete` with relation filters, which returned `originalItems` unasked.
  - Fixed `delete` with `returnOriginalItems` on an entity without primary keys, which built an invalid query. It now deletes by the filters.
  - Fixed `delete`, `update` and `count` with filters that build no condition, such as `{ datetime: {} }`, which deleted, updated or counted every row. They now throw the same error as a call without filters.
  - Fixed the `Date` values in the filters, which the query builder turned into numbers, and the `totalCount` of `find` with `withDeleted`, which left out the deleted rows.
  - BREAKING: A filter with an empty list, also under `$not`, now matches nothing, and the methods skip the query. Before, the filter was dropped, so `delete` and `update` changed every row. In an `$or`, a branch with an empty list is left out.
  - `RDBEntityService.getEntityTarget` now returns `this.repository.metadata.name`, `save` takes `transactionManager` and the required `processObjectAllowedFieldsEnabled` property inside its required `options` parameter, `delete` and `executeUpdate` assign `result.affected` directly, and the constructor reads schema columns and relations without redundant fallbacks.
  - BREAKING: `RDBEntityService.count` no longer accepts `forceTransaction`, `SQLQueryBuilderService.buildQuery` requires `options.include`, `SQLQueryBuilderService` removes `throwErrorOnForbiddenInclude` (forbidden includes always throw), `parseSelect` requires `options` and `options.include`, `applyWhere` drops its empty-item skip, and `ParsedArrayOfFilters` is now a discriminated union on `isArray`. `RDBEntityService` now forwards `withDeletedPerRelation` from private options to `SQLQueryBuilderService.buildQuery` and `count`.
- `packages/data-redis`
  - BREAKING: Renamed to the data layer names: `RedisEntityModule`, `RedisEntityRepositoryModule`, `RedisEntityRepositoryService`, `EntityRepositoryFind*` and `REDIS_ENTITY_REPOSITORY_SCHEMA`.
  - BREAKING: `isArray` entities save and delete single inner items, which they match by the now required `isInnerPrimary` columns. Removed `experimentalDeletionEnabled`.
  - BREAKING: Removed `SaveOptionsOnConflict` (use `DataSaveOnConflict`), `isDeletionDate` and the `flattenArray` option, and `validateItems` is now `validateItem`.
  - BREAKING: A save with `onConflict: doNothing` no longer returns an item that was already stored.
  - BREAKING: `RedisEntityService` no longer takes the store, and `RedisEntityRepositoryModule` no longer exports `RedisStoreService`.
  - Added transactions, the `uuidv7` column type and the `createDate` and `updateDate` column options, which have the same names as in the RDB schemas. In cluster mode, the scans run on all masters and the transactions run per hash slot. With `useHashmap`, the TTLs apply per field (`HEXPIRE`).
  - Fixed simultaneous creates, which could overwrite each other or get the same generated `integer` key. The store's `set` has a new `onConflict` option, and the store has a new `increment` method.
  - Fixed the pagination and `totalCount` of `find`, `findAll` without filters, the top-level `onConflict: doNothing` and the unchecked `EXEC` results.
  - `count` of `RedisEntityService` counts every item when it gets `findAll` instead of filters, like `find`.
  - New `isHashTag` column option, which wraps a primary key value in braces in the item keys. In cluster mode, the items with the same value then share one hash slot, so a transaction writes them atomically.
  - Fixed filters with an empty list of primary key values, which matched every item or threw. Now they don't build the store keys, and they match no item.
  - Fixed `findOne` and `delete` of `RedisEntityService`, which searched with the unprocessed filters, so a filter that isn't a column of the entity reached the search.
  - Fixed the module-level `validationSettings.isEnabled`, which had no effect. An entity's own `isEnabled` comes first, so an explicit `false` turns the validation off for that entity.
  - BREAKING: `RedisEntityRepositoryService.save`, `filterItem` and `getValuesFromResults` now require their `options` parameter.
  - BREAKING: `RedisStoreService.delete` requires `handles: string[]`, and `ScanOptions` is now a discriminated union requiring `count` when `scanAll` is not `true`.
  - `RedisEntityRepositoryService.syncIncrementIndex` now reads the increment key with `RedisStoreService.get` without options and parses the plain counter string with `Number`.
- `packages/data-typeorm`
  - Maps the MySQL, SQLite and Postgres errors to 400 errors, and provides the `RDB_ENTITY_MANAGER` token.
  - `TypeORMDBEntityService.processDBError` now reads `error.message` without defaulting to an empty string and appends a full stop directly without checking whether the message already ends with one.
- `packages/domain-iam`
  - BREAKING: `IAMAuthenticationService`, `IAMMFAService`, `IAMUsersService` and `IAMAuthenticationPassthroughConsumerService` are abstract.
  - BREAKING: `IAMAuthorizationStaticCheckAccessOptions` now requires `resourceContext` whenever `resource` is provided, and `IAMAuthenticationManagerService` types its `authServices` index signature without `| undefined` (using `Object.hasOwn` in `getAuthService`).
  - BREAKING: The id tokens use `jwtIdSecret`, and the provider's tokens are verified with `providerJwtAccessSecret` and `providerJwtIdSecret`.
  - BREAKING: The tokens have an `aud` claim (`jwtAudience`, by default the module name) and an `authService` claim, which replaces `externalTokenAuthService`. Tokens from before the update are refused.
  - BREAKING: `TokenEntity` has a `createdAt` date, and the tokens domain service must enable `find`.
  - BREAKING: `getPayloadsFromExternalTokens` returns the id token payload as `userData`, and the OAuth2 service puts the provider's user in `userData.data.user`, so `idTokenPayload.email` becomes `userData.data.user.email`.
  - BREAKING: `checkAccessTokenExistsLocally` is now `checkTokenExistsLocally`, and `decodeAccessToken`, `getUserFilterLogSuffix`, `getUserSecretFields` and `checkAccessWithStorage` are removed. The protected methods read the config and the auth service themselves.
  - BREAKING: `TokenManagerCreateData` requires `type`, `verifyAccessToken` requires its options, and `checkAccess` no longer takes `logger`.
  - Added the renewal of external tokens, the `purgeOldFromData` option, the userinfo call of `IAMAuthenticationOAuth2Service`, `IAMAuthenticationManagerService.getAuthorizedUser` and `IAMAuthorizationService.filterOutputData`.
  - Fixed the renewals, the token store check, the lookup of the last id token and `verifyToken` in ESM. The failed token checks and renewals log the error's message and stack.
  - `getAuthorizedUser` finds the user by the module's `defaultUserIdentifierField`, so a domain whose users have another identifier than `id`, such as the email, authorizes them too.
  - `IAMAuthenticationManagerService.authenticate` adds an overload for `step: AppConfigDomainIAMAuthenticationStep.Complete` that returns `IAMAuthenticationManagerAuthenticateCompleteReturnData<User>`, and `IAMAuthorizationService.matchUserFieldToInput` passes `arrayItemsShouldBeUnique: true` when reading user field values with `getNested`.
  - BREAKING: `IAMAuthenticationUserLocalCompleteOptions` and `IAMAuthenticationUserLocalInitiateOptions` require `contextIdentifierField` (removing the `defaultUserIdentifierField` fallbacks in `IAMAuthenticationUserLocalService`), and `IAMAuthorizeApiKeyData` requires `signature` and `signatureContent` (removing the missing `signatureContent` check in `IAMAuthorizationService.authorizeApiKey`).
  - BREAKING: Added the abstract `IAMExternalAuthenticationService` class with abstract `refreshExternalAccessToken` and `verifyExternalAccessToken` methods, moved both methods off `IAMAuthenticationService`, updated `IAMAuthenticationOAuth2Service` and `IAMAuthenticationConsumerService` to extend it, and renamed `IAMTokenManagerService`'s `authServices` map to `externalAuthServices` and narrowed it to `IAMExternalAuthenticationService` instances (adding `usesExternalTokensAsLocal`).
- `packages/domain-iam-okta`
  - `IAMAuthenticationOktaService.refreshExternalAccessToken` renews Okta's tokens.
  - BREAKING: `getUserDataFromExternalTokenPayloads` reads `userData.data.user` and returns `null` only without an `email` and a `name`. The `email`, `firstName` and `lastName` result fields are optional.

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
