# 1.0.0-beta10
- Common
  - Vulnerability fixes, based on npm audit.
  - BREAKING: Every package and app requires Node.js 26.1.0 or later, which its `engines` field states, because the packages generate their v7 UUIDs with `crypto.randomUUIDv7` of `node:crypto`.
  - The packages generate their UUIDs with `node:crypto` instead of the `uuid` package, and `@node-c/core`, `@node-c/data-clickhouse`, `@node-c/data-rdb`, `@node-c/data-redis` and `@node-c/data-typeorm` no longer depend on `uuid`.
  - BREAKING: The base classes inject the values that the whole app or module shares, which are the `ConfigProviderService`, the `LoggerService` and the module name, as `@Inject` properties instead of constructor parameters. Subclasses no longer take or pass these values, and their constructors change as follows:
    - `@node-c/core`: `DataEntityService` takes `(entityName)`, injects the data module name from the `DATA_MODULE_NAME` token as a property, and no longer has the `settings` property. `DomainEntityService` takes `(dataEntityService, defaultMethods?, additionalDataEntityServices?, defaultAdditionalDataEntityServicesOptions?)`.
    - `@node-c/data-rdb`, `@node-c/data-typeorm` and `@node-c/data-clickhouse`: the entity services take `(repository, schema)`, and `RDBEntityService` injects `SQLQueryBuilderService` as a property. The TypeORM and ClickHouse repository modules, and the Redis entity repository module, provide and export the `DATA_MODULE_NAME` token of their data module. `SQLQueryBuilderService` takes `(dbConfigPath)`, and it detects the database type and throws the "Unsupported RDB type" error in `onModuleInit`.
    - `@node-c/data-redis`: `RedisEntityService` takes `(repository)`. `RedisEntityRepositoryService` takes `(schema, store)` and `RedisStoreService` takes `(client)`.
    - `@node-c/api-common`, `@node-c/api-http` and `@node-c/api-rest`: the entity controllers no longer take the logger, so a REST controller takes `(domainEntityService, dtos, reflector, defaultRouteMethods?)`. The access control interceptor, the exception filter and the middlewares lose the same parameters.
    - `@node-c/domain-iam` and `@node-c/domain-iam-okta`: the authentication services take `(serviceName)`, and the local user services take `(serviceName, mfaServices?)`. `IAMAuthorizationService` takes `(tokenManager?)`, `IAMTokenManagerService` takes `(authServices, domainTokensEntityService?)` and `IAMAuthenticationManagerService` takes `(authServices, dataUsersAuthCacheService?, domainUsersEntityService?, tokenManager?)`. `IAMMFAService`, `IAMMFATOTPService` and `IAMUsersService` have no constructor parameters. The IAM services read the module name from the `DOMAIN_MODULE_NAME` token of `@node-c/core`, so the module that provides them must provide that token.
    - Nest injects the properties only into the instances that it creates, so provide these classes with `useClass` instead of creating them with `new` or in a `useFactory`.
- `packages/api-common` (new)
  - The API code that the HTTP and REST packages share: the DTOs, `DefaultDtos`, `APIEntityDtos` and the body and options types, `UpdatableValidationPipe`, `@RewriteValidationOptions`, the DTO transformers, the `APIEntityMethod` enum and the abstract `APIEntityBase` class. `APIEntityBase` holds `allDefaultMethods`, `getDefaultDtos`, `getEnabledMethods` and `processNestedValidations`, its constructor stores the enabled methods, and the REST controller implements its `checkMethod`. `@RewriteValidationOptions` and `REWRITE_VALIDATION_OPTIONS` are in their own decorators file, and the package exports them under the same names.
  - Added `APIAuthorizationService`, which the HTTP authorization middleware injects, and which the HTTP API module provides. Its `authorizeTokens(tokens)` checks the bearer tokens with the IAM authorization service, loads the user with the authentication manager, and returns the user, the renewed tokens and the type of any error (`APIAuthorizationErrorType`), which the middleware turns into its own error. Before, the middleware had this code itself.
  - Added the `BEARER_AUTHORIZATION_PATTERN` and `SESSION_COOKIE_NAME` constants, which the HTTP API uses for the `Authorization: Bearer` header and the `sid` cookie.
  - `UpdatableValidationPipe` applies the options of `@RewriteValidationOptions` to each validation call, instead of changing the options of the shared pipe instance while a validation awaits. Before, two concurrent requests could validate with each other's options. It also keeps the pipe's other validator options, such as `validationError`, for the DTOs with their own options.
  - The options of `UpdatableValidationPipe` are optional for the DI, and they default to `{ whitelist: true }`, so `@UsePipes(UpdatableValidationPipe)` creates a pipe that validates and whitelists the DTOs.
  - BREAKING: The values of `APIEntityDtos` are DTO classes (`Type<Dto['Find']>` and so on), instead of DTO instance types, so `getDefaultDtos` and an object with extended DTO classes need no casts.
  - BREAKING: `dtoTransformBoolean` returns `undefined` for a missing value, instead of `false`, so a validated object holds only the boolean options that the request sent. The domain and data services apply their own defaults to the options that a request leaves out. For example, an API find without `individualSearch` now uses the `defaultIndividualSearchEnabled` setting of a Redis store, and an `optionsOverridesByService` entry without `runOnNoFirstServiceResultOnly` now uses the domain default of `true`.
  - BREAKING: `DeleteDto` and `UpdateDto` require `filters`. Before, the `@IsOptional()` of the inherited `filters` property skipped the required check. Their base DTOs no longer declare `filters`, and the options DTOs of `optionsOverridesByService` declare them as optional. The `filters` of `FindOneDto` stay optional, because a REST `findOne` takes the id from its path, and they must be a non-empty object when a client sends them.
  - The access control code that doesn't depend on the transport: the `@AccessControlContext` and `@AccessControlResource` decorators and the `AccessControlContextValue` type, which moved here from `@node-c/api-http`, and the abstract `APIAccessControlBase` class with `getModuleName` and `getResourceData`, which `HTTPAccessControlInterceptor` extends.
  - Added `Constants` with the `API_MODULE_AUTHORIZATION_SERVICE` and `API_MODULE_AUTHENTICATION_MANAGER_SERVICE` tokens, which `APIAuthorizationService` injects.
  - Depends on `@node-c/domain-iam`, for the `ACCESS_CONTROL_MODULE_NAME` token.
  - `APIAuthorizationService.authorizeTokens` also returns the `userId` from the content of the access token.
- `apps/test`
  - `DataDBUsersService` passes the data of `create` and the options of `updatePassword` on as they are, without copying or defaulting them.
  - The `course` entity of the `cache` data module sets `defaultIndividualSearchEnabled: false`, so the API finds that leave out `individualSearch` keep searching that store with wildcards.
  - `main.ts` starts the apps with `async`/`await` and `try`/`catch`, without promise chains.
  - Added e2e tests for the deletion of a single token from a user's stored tokens, and of the stored tokens when the last one is deleted.
  - The tokens domain services of the `iam`, `coursePlatformFederated` and `coursePlatformStandalone` domains enable `find`, and list their methods with the `DomainMethod` enum.
  - The `iam` and `coursePlatformStandalone` IAM modules set `purgeOldFromData: false`, because the e2e tests keep several sessions of the same user while they check every token against the token store.
  - The e2e tests that sign their own access and refresh tokens add them to the token store with the new `storeTestToken` helper, because the IAM module accepts only the stored tokens. The token types of the tests come from the new `TestTokenType` enum, and the new `connectToCacheAuth` and `getStoredTestTokens` helpers read the token store.
  - Added e2e tests for the id tokens: a renewal replaces the user's newest stored id token, a login with the same id token content keeps the user's other id tokens, a login with different content replaces them, and a login compares its id token with the newest stored one by its `createdAt` date, and not with the last one in the store.
  - The OAuth2 and TOTP controllers of the auth mock and the users controller of `coursePlatformFederated` apply `UpdatableValidationPipe` with `@UsePipes`, because the HTTP API module no longer registers a global pipe.
  - The `storeTestToken` helper sets the `createdAt` of the tokens that it stores, as the Redis repository does, because it writes them to the store directly.
  - Added the `courseBookmarks` Redis entity to the `cacheHashmap` data module, with each user's bookmarks in the `library.bookmarks` array of the user's stored value.
  - Added the `courseLibrary` Redis entity to the `cacheHashmap` data module: the whole stored value of a user's library, which holds the bookmarks. Both entities use the `courseLibraries` store key.
  - Creating a course through the delegated courses domain creates the lessons in its `lessons` that have no `id` with one bulk create of the lessons data service, in the same DB transaction as the course, and links them to the course with the existing lessons. Added e2e tests for the create, and for a failed course create that leaves no new lessons.
  - Added the `startWithRedisSchemaVariant` startup script and an e2e test for an `isArray` schema without `isInnerPrimary` columns. Added its `doNothingOnConflict` variant, which saves an entry twice with `onConflict: doNothing`, and an e2e test that checks that the first value stays. Added its `dateColumns` variant, with an e2e test that checks that a saved entry gets a creation date and an equal update date, that an update keeps the creation date and moves the update date forward, and that a new entry keeps the creation date that it is given.
  - BREAKING: The Redis entities of `cacheBase` no longer have a `deletedAt` column, because Redis deletes the items and nothing sets the column.
  - The variant enums of the startup scripts (`DataModuleVariant` and the new `RedisSchemaVariant`) are in `*.definitions.ts` files, so the `00.general` spec names its variants with them. The Redis schema script runs its variant through a lookup map of the variants to their methods, without an if-chain.
  - The domain services of the test app have no methods with one caller, except the ones that the complexity limit keeps.
  - Every spec has a single `describe` block, without nested ones. The pagination tests of spec 02 are defined by a function that the block calls.
  - Added the `cacheCluster`, `cacheClusterHashmap`, `cacheSentinel`, `cacheSentinelHashmap` and `cacheSentinelReplica` data modules, which run the courses cache against a Valkey cluster and a Valkey Sentinel setup. They require the new `DATA_CACHE_CLUSTER*` and `DATA_CACHE_SENTINEL*` environment variables.
  - Added e2e tests for the reads and writes of the Redis entity service in cluster and sentinel mode, for the replica reads and rejected replica writes, and for a Sentinel failover. They are in the create, bulk create, update and delete specs (02, 04, 06 and 07).
  - Added e2e tests for the pagination and the `totalCount` of the Redis entity service, in key and hashmap mode, with individual and wildcard search.
  - The global setup flushes the cluster masters and the Sentinel primary.
  - Removed the unused `DBEntityClass` and `Placeholdererror` classes.
  - `DataDBUserSubscriber` takes the entity name from the users entity schema, and no longer injects the users data service.
  - The passthrough consumer of the standalone course platform sets `providerJwtAccessSecret` to the SSO app's access secret, from the new `DOMAIN_COURSE_PLATFORM_STANDALONE_PASSTHROUGH_CONSUMER_PROVIDER_JWT_ACCESS_SECRET` environment variable.
  - Added the test-only `userLocalWrongSecret` consumer of the federated course platform, configured with a wrong SSO access secret through the `DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_WRONG_SECRET_PROVIDER_JWT_ACCESS_SECRET` environment variable, and an e2e test for its failed login.
  - The IAM domain modules have a `jwtIdSecret`, from the new `DOMAIN_IAM_JWT_ID_SECRET`, `DOMAIN_COURSE_PLATFORM_FEDERATED_JWT_ID_SECRET` and `DOMAIN_COURSE_PLATFORM_STANDALONE_JWT_ID_SECRET` environment variables. The federated course platform has the same one as the SSO app, and the standalone passthrough consumer gets the SSO app's as `providerJwtIdSecret` (`DOMAIN_COURSE_PLATFORM_STANDALONE_PASSTHROUGH_CONSUMER_PROVIDER_JWT_ID_SECRET`).
  - Added the test-only `userLocalWrongIdSecret` consumer of the federated course platform, configured with the right SSO access secret and a wrong SSO id secret through the `DOMAIN_COURSE_PLATFORM_FEDERATED_USER_LOCAL_WRONG_ID_SECRET_*` environment variables, and an e2e test for its failed login.
  - `DataDBUserSubscriber` hashes the `plainTextPassword` of a created or updated user into `password`, with the HMAC algorithm and secret of the new `passwordHashing` settings of the `db` data module.
  - Added the `apiAccessControlWithoutLocals` and `apiAccessControlWithoutModuleName` startup variants and their e2e tests, for the 403 and 500 responses of `HTTPAccessControlInterceptor`.
  - The controllers import `@AccessControlContext` from `@node-c/api-common`, and the API modules provide the IAM services with the `API_MODULE_AUTHORIZATION_SERVICE` and `API_MODULE_AUTHENTICATION_MANAGER_SERVICE` tokens of `@node-c/api-common`.
  - `DataDBUsersService.updatePassword` checks the current password against the stored HMAC hash, and stores the new password through `plainTextPassword`, so `DataDBUserSubscriber` hashes it. Before, it compared and stored the plain text passwords. The subscriber has the new public `hashPassword` method for this.
  - Added the `cacheAuthMock` data module, which stores the authorization codes and the TOTP enrollments of the auth mock in Valkey, so the auth mock keeps no state in memory. An authorization code expires after 10 minutes, and the token endpoint deletes it when it reads it. The module requires the new `DATA_CACHE_AUTH_MOCK_*` environment variables.
  - The OAuth2 auth mock uses enums for its grant types, response types, token names, token types and algorithms, instead of string literals.
  - The `datetime` columns of the audit entities have `isCreationDate: true`, so the ClickHouse repository sets and formats their dates, and the audit entity services no longer set them. The `id` column of the entity audit logs has `generated: true`, so the repository generates it, and `DataAuditEntityAuditLogsService` no longer overrides `create` and `bulkCreate`. The IAM user local authentication service creates the login logs through `DataAuditUserLoginLogsService.create`, which returns the inserted row.
  - The name of every entity schema constant ends with `EntitySchema`, in all the data modules: for example, `DataDBLessonEntity` is now `DataDBLessonEntitySchema`, and `DataCacheCourseSchema` is now `DataCacheCourseEntitySchema`.
  - Removed the empty `complete` overrides and the unused `userLoginLogsService` injections of six authentication services, and the passthrough consumer wrappers of the standalone course platform that only called the base methods.
  - Removed the casts that the new types make unnecessary, the commented-out code and the comments that repeat the names of the e2e test cases.
  - The data module startup script registers only the modules of the variant that it runs, and picks the variant from the new `DataModuleVariant` enum. Added its `typeORMDeprecatedEntityName` variant, which connects to the test MySQL database with an entity schema whose export name ends with the deprecated `Entity`, and its `clickHouseDatetimes` variant, which writes login logs to its own `dataModuleVariantLoginLogs` table of the test ClickHouse database, which the global setup creates, with an ISO string that has a time zone offset and with a value in the ClickHouse format, and reads them back. Added e2e cases for both in the `00.general` spec.
  - The e2e tests define no functions inside other functions. Their helpers are top-level functions of the specs, or shared helpers in `e2e.common.ts`, such as the new `signStoredTestToken`, which signs a token and adds it to the token store.
  - The e2e tests and the global setup parse the env file with `parseEnv` of `node:util` instead of `dotenv`. The global setup throws an error when the env file has no Redis hosts or ports.
  - Fixed the teardown of the e2e tests, which never stopped the apps on ports 2061 and 2051 because of a broken regular expression. The teardown now sends SIGINT once to each process, even when the process listens on several ports, because a second signal stopped it before V8 wrote its coverage data.
  - The token endpoint of the auth mock accepts the `refresh_token` grant. Its refresh tokens are signed, so that it can read their user without storing them, and the `refreshTokenLengthInBytes` setting is removed.
  - Removed the unused `updatePassword` method of `DataDBUsersService`.
  - Added e2e tests for the renewal of Okta's expired access token, for a failed renewal that deletes the stored tokens, for filters on the aliased fields of relations, for the cache finds and updates that don't match all filters, and for edge cases of the data packages and the token store in the `01`, `02` and `07` specs.
  - The app depends on Express 5 instead of Express 4, which `@nestjs/platform-express` already ran.
  - Removed the TODO comments from the code. The ones that describe future work are in `tmp/todo.md`.
  - Added the `pg` dependency, for the Postgres data module of the e2e tests.
- `apps/first-steps`
  - `main.ts` passes the app module class to `NodeCApp.start` without a cast, and starts the app with `async`/`await` and `try`/`catch`, without a promise chain.
  - The tasks entity schema is now `DataDBTaskEntitySchema`, instead of `DataDBTaskEntity`.
  - The app depends on Express 5 instead of Express 4.
- `packages/core`
  - BREAKING: `httpRequest` sends its requests with the global `fetch` of Node.js instead of axios, and the package no longer depends on `axios`:
    - The new `requestInit` option takes the extra `fetch` options and replaces `axiosConfig`.
    - `headers` takes string values only, and `fullResponse.headers` holds the response headers as an object of strings.
    - The query of a GET request and the body of an `isFormData` request are serialized with `qs`, the same way as the content of the request signature. Any other body is sent as JSON.
    - Unlike axios, `fetch` doesn't add a `Content-Type: application/json` header for a JSON body by itself, so set `isJSON` to send it.
    - The response body is parsed as JSON when its `Content-Type` header says JSON. Otherwise, `data` holds the body as text.
  - The config provider parses the env files with `parseEnv` of `node:util` instead of `dotenv`, and the package no longer depends on `dotenv`.
  - The default pino params give each HTTP request a v7 UUID as its id, instead of a v4 UUID.
  - The definitions files hold only types, interfaces and enums. `APP_CONFIG_FROM_ENV_KEYS`, `APP_CONFIG_FROM_ENV_KEYS_PARENT_NAMES` and `typeORMTypesByRDBType` moved to the new `configProvider.constants.ts`, and `DOMAIN_ENTITY_SERVICE_DEFAULT_METHODS` moved to the new `domain.entity.service.constants.ts`. The package exports them under the same names.
  - `NodeCApp.start` closes every app that it has already created, including the failed one, when any step of the startup fails, for example because a port is taken, and then throws the error. It logs the errors of the closes that fail. Nest runs the lifecycle hooks before it listens, so the failed app had already opened its connections, and before this fix they stayed open.
  - Added the `DomainActionSource` enum (`user` and `system`) and the `DomainBasePrivateOptions` type, with the optional `userId`, `source` and `requestId`. Every domain private options type includes it. The API layer sets them, and the client can't.
  - Added `LoggerService.getRequestId()`, which returns the `reqId` that pino-http binds to the logging context of an HTTP request. pino-http binds it only with `quietReqLogger`, which the default params set.
  - `DataEntityService.processObjectAllowedFields` has overloads, and returns an array for an array and an object for an object. Before, it returned an object for any one-item result, so a one-item `bulkCreate` with `processInputAllowedFieldsEnabled` returned an object instead of an array, and every caller cast the result.
  - `DomainEntityService` passes the arguments of a method on to its additional data services as a shallow copy of the arguments list, with new options. Before, it deep-cloned all the arguments, including the data and the transaction manager, which nothing changes.
  - The config provider, `httpRequest` and the TypeORM module spread the optional option objects directly, without defaulting them to `{}` first.
  - Added the static `ConfigProviderService.typeORMDataModuleTypes`, which lists the data module types that use TypeORM. `NodeCApp` and the `generateDatasourceFiles` script generate the datasource files only for these types, instead of skipping a list of the other types. The script runs with top-level `await` and `try`/`catch`, instead of a promise chain.
  - `loadDynamicModules` puts the exports whose names end with `EntitySchema` into `entities`, to match the new naming of the entity schemas. DEPRECATED: The exports whose names end with `Entity` still go into `entities`, but each one logs a deprecation warning with `console.warn`. Rename them, for example `DataDBCourseEntity` to `DataDBCourseEntitySchema`, because a later release will stop loading them.
  - `NodeCApp.start` takes the app modules as module classes or as dynamic modules (`(DynamicModule | Type)[]`), so an app module class needs no cast.
  - The `loadDynamicModules` util is in `loadDynamicModules.method.ts`, and its `ProviderWithInjectionToken` and `RegistrableModule` types are in `loadDynamicModules.definitions.ts`, like the other utils. The package index now exports `RegistrableModule` too.
  - BREAKING: The CRUD methods of `DataEntityService` (`bulkCreate`, `count`, `create`, `delete`, `find`, `findOne` and `update`) are abstract, instead of throwing a "not implemented" error.
  - `DataEntityService.getEntityName` returns the entity's name, so the errors of `DomainEntityService` show it, instead of "(no entity name)". It no longer takes the `noError` argument.
  - The `nestedFieldPath` types and functions (`joinFieldNames` and `parseEscapedFieldName`) are exported.
  - Added the `providerJwtAccessSecret` option to the `nodeC` settings of the IAM authentication services, for a consumer's check of the signature of the provider's access token, and the `providerJwtIdSecret` option, for the check of the provider's id token.
  - BREAKING: Added the required `jwtIdSecret` option to the IAM domain module config, from `DOMAIN_<MODULE>_JWT_ID_SECRET` (the new `JWT_ID_SECRET` field of the default `DOMAIN.IAM` env keys).
  - Added the `isGenericObject` util.
  - Added the `purgeOldFromData` option to the IAM domain module config types (`AppConfigCommonDomainIAM` and `AppConfigProfileDomainIAM`).
  - The public overload of `DomainEntityService.create` takes the `Options` type argument of its implementation, for data services with their own create options.
  - Added the protected `DomainEntityService.omitUnrequestedOriginalItems`, for subclasses that force `returnOriginalItems` on a `delete`. It removes `originalItems` from the result, and from each entry of `resultsByService`, unless the caller asked for them at the top level or in the service's `optionsOverridesByService` entry.
  - BREAKING: Added the abstract `DataEntityService.transaction(run)`, which the RDB and Redis data services already implement, and custom data entity services implement too.
  - BREAKING: `methodArgs` and `optionsArgIndex` of `DomainRunMethodInAdditionalServicesOptions` are required, since every call of `runMethodInAdditionalServices` passes them.
  - BREAKING: Added the abstract `DataEntityService.getPrimaryKeys`, which custom data entity services implement.
  - BREAKING: Added the abstract `DataEntityService.getColumnNames`, which custom data entity services implement. `processObjectAllowedFields` gets the allowed fields from it, so `ProcessObjectAllowedFieldsOptions` no longer has `allowedFields`.
  - `NodeCApp` no longer configures Express and the client errors of the HTTP server, which `HTTPAPIModule` of `@node-c/api-http` does now, and the protected static `startListeners` method is removed.
- `packages/data-clickhouse`
  - Fixed `ClickHouseDBEntityService.getPrimaryKeys`, which returned `undefined`. The service redeclared the `primaryKeys` of `RDBEntityService` and copied them from the repository, whose constructor hadn't run yet because of the `forwardRef` between the repository and the entity manager. The service now uses the primary keys that `RDBEntityService` reads from the same schema.
  - `ClickHouseDBRepositoryModule` exports the ClickHouse client token, instead of declaring a second provider for it.
  - `ClickHouseEntityManager.transaction` returns the result type of its callback, instead of `unknown`.
  - `ClickHouseDBRepository.save` waits for the insert and returns the saved data, like the save of TypeORM, instead of the query summary of the insert. So `create` and `bulkCreate` of `ClickHouseDBEntityService` return the inserted rows.
  - `ClickHouseDBRepository.save` formats the `Date` objects and the ISO strings of the `DateTime` columns as `YYYY-MM-DD hh:mm:ss` before the insert, and it sets the current date on the `isCreationDate` columns that the data leaves out. It also generates a UUID for each `UUIDV4` or `UUIDV7` column with `generated: true` that the data leaves out. It doesn't change the data that it receives.
  - BREAKING: The `UUID` member of `ClickHouseDBEntitySchemaColumnType` is replaced by `UUIDV4` and `UUIDV7`, as in the Redis column types. A generated `UUIDV4` column gets a v4 UUID and a generated `UUIDV7` column gets a v7 UUID, from `node:crypto`.
  - Removed the circular dependency between `ClickHouseDBRepository` and `ClickHouseEntityManager`, which needed `forwardRef`. The new `ClickHouseConnectionService` runs the queries and the inserts with the ClickHouse client, and the repository and the select query builder use it instead of the entity manager. The repository module provides the entity manager under the `RDB_ENTITY_MANAGER` token.
  - `ClickHouseEntityService` implements `processDBError` and returns the error as it is.
- `packages/data-rdb`
  - Added `RDBEntityService.getPrimaryKeys`, which the ClickHouse entity service inherits.
  - Added `RDBEntityService.getColumnNames`, which the ClickHouse entity service inherits.
  - Fixed `RDBEntityService.delete` with relation filters, which returned the deleted items as `originalItems` without `returnOriginalItems`.
  - Added `RDBEntityService.transaction`, which runs a function in a new transaction of the entity's repository and passes it the `transactionManager`, so that a domain service can run the operations of several entity services of the same data module in one transaction.
  - `RDBEntityService.update` with `returnData` reads the updated rows again by their primary keys, because the update can change the fields of its filters.
  - `RDBEntityManager.transaction` returns the result type of its callback, instead of `unknown`.
  - `bulkCreate`, `create` and `update` of `RDBEntityService` use their data as their types describe it, an array for `bulkCreate` and an object for the others, without unwrapping or wrapping it first. The query builder spreads its optional `where`, params and include objects directly. The callers of `processObjectAllowedFields` no longer cast its result.
  - BREAKING: Removed the protected `buildUpdateQuery`, `getEmptyUpdateResult` and `getUnchangedItemsUpdateResult` methods of `RDBEntityService`. The protected `executeUpdate` takes the data to update instead of a query builder, and gets `items`, `transactionManager` and `where` in its options. It builds the update query itself, and it returns the count of the found items without a query when there is no data to update.
  - BREAKING: `RDBEntityService` is abstract, and its subclasses implement `processDBError`. Its static `handledErrorCodes` moved to `TypeORMDBEntityService`.
  - BREAKING: `RDBEntityService` injects the entity manager from the new `RDB_ENTITY_MANAGER` token, and the `RDBRepository` type no longer has `manager`. The repository modules of the RDB packages provide the token.
  - `RDBEntityService.find` reads `findAll` as a boolean, and no longer accepts the string `'true'`. The DTOs of the REST API already convert the query strings with `dtoTransformBoolean`.
- `packages/data-typeorm`
  - `TypeORMDBRepositoryModule` exports the datasource token, instead of declaring a second provider for it.
  - `TypeORMDBModule` no longer passes `failOnConnectionError` and the logger to TypeORM in the datasource options.
  - `TypeORMDBEntityService` maps the MySQL, SQLite and Postgres errors with the known codes to `ApplicationError`s with status 400, which `RDBEntityService` did before. The Postgres unique-violation message names the column from the error's `detail`.
  - `TypeORMDBRepositoryModule` provides and exports the `RDB_ENTITY_MANAGER` token of `@node-c/data-rdb`, with the entity manager of the repository.
- `packages/data-redis`
  - Added the `uuidv7` column type (`EntitySchemaColumnType.UUIDV7`), whose generated primary keys are v7 UUIDs. The `uuidv4` type stays, and its keys are still v4 UUIDs. `RedisStoreService` gives each transaction a v7 UUID as its id.
  - BREAKING: Removed `SaveOptionsOnConflict`, which only repeated `DataSaveOnConflict` of `@node-c/core`, as a value and as a type. Use `DataSaveOnConflict` instead.
  - `RedisEntityService.create` passes its data to the repository as it is, and returns the first item of the array that the repository's `save` always returns, without checking whether the data or the result is an array. The callers of `processObjectAllowedFields` no longer cast its result.
  - Added `RedisEntityService.getPrimaryKeys`, which returns the primary keys of the repository.
  - Added `RedisEntityService.getColumnNames`, which returns the column names of the repository.
  - The deletion of inner items from `isArray` entities, including the arrays in their `nestedObjectContainerPath`, is complete and always on. For schemas with `isInnerPrimary` columns, `delete` removes only the inner items whose inner primary key values match (compared through `innerPrimaryKeysMap`), writes the rest back with their TTL kept, and deletes a stored array left without items. With it, the IAM token deletions remove only the given token, instead of all tokens of its type of the user.
  - BREAKING: `create` and `update` of `isArray` entities write each item into the stored array, or into the array of the `nestedObjectContainerPath` inside the stored value, matching the existing inner items by their `isInnerPrimary` columns, instead of replacing the stored value with the given items. `onConflict` applies to the matched inner item, and an item that matches none is added. A new item is rejected when the path matches more than one array.
  - BREAKING: `isArray` schemas require at least one `isInnerPrimary` column, and the repository throws an error at startup without one.
  - BREAKING: Removed the `experimentalDeletionEnabled` flag of `RedisEntityRepositoryService`.
  - `RedisStoreService` keeps the values that a transaction has set or deleted until it ends, and `get` takes a `transactionId` to read them, so the saves and deletes of a transaction see its earlier ones. The repository passes the `transactionId` to its reads.
  - Added `RedisStoreService.transaction`, which runs a function in a new transaction, ends it when the function succeeds, and discards the transaction's queued commands and values when the function throws. `RedisEntityRepositoryService.transaction` runs it on the repository's store, and `RedisEntityService.transaction` runs it through the repository, so that a domain service can run the operations of several entity services of the same data module in one transaction. `RedisEntityRepositoryService.save` takes partial entities, so `RedisEntityService` passes its data without a cast. The forced transactions (`forceTransaction`) of `RedisEntityService` use it, so a failed save or delete no longer leaves its transaction in the store.
  - BREAKING: `RedisEntityService` no longer takes the store in its constructor, and `RedisEntityRepositoryModule` no longer exports `RedisStoreService`. The entity services work with the store only through their repository.
  - BREAKING: Removed the `flattenArray` option of `getValuesFromResults` and the `indexes` of its result, and replaced `validateItems` with `validateItem`, which validates one item.
  - `filterItem` takes a `keysToCheck` option, which limits the comparison to the given keys.
  - Fixed the pagination of `find`. The page offset was used as the `SCAN`/`HSCAN` cursor, so the pages after the first one skipped or repeated items, and the individual search counted the offset in handles instead of matched items. Every page is now read from the start of the store and counts the matched items.
  - Fixed a top-level `save` with `onConflict: doNothing`, which overwrote the stored entry with the same primary keys. It now keeps the stored entry, returns it and writes nothing, as the inner items of `isArray` entities already did. The repository picks the conflict behavior of each `onConflict` value from a lookup map, for the top-level entries and the inner items alike, and its internal saves skip the conflict check with the new `checkConflicts` option of `prepare`, instead of passing `doNothing`.
  - `RedisEntityRepositoryService` supports the `isCreationDate` columns, which it ignored before. A save sets the current date on the `isCreationDate` columns that the item leaves out, for the top-level entries and the inner items of `isArray` entities alike. When a save with `onConflict: update` or an `update` merges an item into a stored one, the stored creation dates stay. `isUpdateDate` and `isDeletionDate` are still not supported.
  - Fixed `find` with `findAll` and no filters, which scanned `<storeKey>*` and also returned the items of entities whose store key starts with the same text (such as `courseBookmarks` for `course`). It scans `<storeKey><delimiter>*`.
  - Fixed the `totalCount` of a paged `find`, which counted only the matches of its first 100 items. It now counts with `findAll`.
  - In cluster mode, the scans run on every master node, instead of only on one.
  - In cluster mode, the commands of a transaction are grouped by the hash slots of their keys, with one `MULTI` block per slot, and a multi-key delete runs one `DEL` per slot, since Redis Cluster rejects them across slots.
  - `endTransaction` now checks the results of `EXEC` and throws an error with the failed `MULTI` blocks, instead of ignoring them.
  - `RedisStoreService.delete` inside a transaction returns the number of items that exist when it's queued, instead of 0.
  - With `useHashmap`, the TTL is applied to each field with `HEXPIRE` (Redis 7.4+, Valkey 9.0+), instead of not at all.
  - `RedisStoreService.set` runs its commands in one `MULTI` block outside transactions too, so that a value and its TTL are set together, and takes a `keepTTL` option.
  - `RedisStoreService.scan` takes and returns a `nodeIndex`, which continues a cluster scan on the right node.
  - BREAKING: The source folders, files and exported names follow the naming of the data layer parts (`entityModule`, `entityRepository` and `entityService`): `RedisModule` is now `RedisEntityModule` (with `RedisEntityModuleOptions`), `RedisRepositoryModule` is `RedisEntityRepositoryModule` (with `RedisEntityRepositoryModuleOptions`), `RedisRepositoryService` is `RedisEntityRepositoryService`, the `RepositoryFind*` types are `EntityRepositoryFind*`, and `Constants.REDIS_REPOSITORY_SCHEMA` is `Constants.REDIS_ENTITY_REPOSITORY_SCHEMA`. The repository's errors start with `[RedisEntityRepositoryService <entity>]`.
  - `RedisEntityRepositoryService` supports the `isUpdateDate` columns. Every save sets the current date on them, including an update that merges the item into a stored item.
  - BREAKING: Removed the `isDeletionDate` column flag from the Redis `EntitySchema`, because Redis deletes the items and the repository never set such a column.
  - `RedisEntityService.find` reads `findAll` as a boolean, and no longer accepts the string `'true'`. The DTOs of the REST API already convert the query strings with `dtoTransformBoolean`.
- `packages/api-http`
  - `HTTPAuthorizationMiddleware` stores the id of the authorized user in `req.locals.userId`.
  - BREAKING: Removed the `AUTHORIZATION_INTERCEPTOR`, `ERROR_INTERCEPTOR` and `HTTP_EXCEPTION_FILTER` constants. `HTTPAPIModule` no longer provides `HTTPAccessControlInterceptor` and `HTTPErrorInterceptor` under the first two, because nothing injected them: the controllers apply the interceptors with `@UseInterceptors`, and `RESTAPIEntityController` does so for the entity controllers.
  - BREAKING: `HTTPAuthorizationMiddleware` authorizes a bearer token with the injected `APIAuthorizationService` of `@node-c/api-common`, in its protected `authorize` method, which also sets the refreshed tokens. It no longer has the protected `getUser` and `setRefreshedTokens` methods, and it no longer injects the authentication manager or takes the `User` type parameter. It has no constructor parameters, and it injects the IAM authorization service and the token manager as optional properties. `HTTPAPIModule` provides `APIAuthorizationService`.
  - BREAKING: The protected `authorizeApiKey` method of `HTTPAuthorizationMiddleware` no longer takes `authorizationService` and `moduleConfig` in its data. It reads the injected authorization service and the new protected `moduleConfig` getter from the class.
  - `HTTPAuthorizationMiddleware.use` is `async`, and it catches the errors of `authorize` with `try`/`catch` instead of a promise chain. The `ApiKey` pattern is a class property, and the bearer pattern and the `sid` cookie name come from the `Constants` of `@node-c/api-common`.
  - `HTTPAccessControlInterceptor` filters the response data with `IAMAuthorizationService.filterOutputData`, which works on a copy, instead of changing the handler's returned object.
  - BREAKING: `@AccessControlContext`, `@AccessControlResource` and the `AccessControlContextValue` type moved to `@node-c/api-common`. `HTTPAccessControlInterceptor` extends `APIAccessControlBase` of `@node-c/api-common`, which now holds `getModuleName` and `getResourceData`.
  - BREAKING: The `API_MODULE_AUTHORIZATION_SERVICE` token moved to the `Constants` of `@node-c/api-common`, and the `AUTHORIZATION_MIDDLEWARE_AUTHENTICATION_MANAGER_SERVICE` token moved there as `API_MODULE_AUTHENTICATION_MANAGER_SERVICE`, because `APIAuthorizationService` of `@node-c/api-common` injects both tokens. `AUTHORIZATION_MIDDLEWARE_TOKEN_MANAGER_SERVICE` stays in `@node-c/api-http`.
  - The utils follow the `common/utils/<name>/<name>.method.ts` layout of `@node-c/core`, and the exception filter's file is `filters/http.filters.exception.ts`, instead of `filters/http.filtes.exception.ts`. The package index exports the same names, so only deep imports of the old `dist` paths need a change.
  - BREAKING: `HTTPAPIModule` no longer registers a `ValidationPipe` as `APP_PIPE`. Nest applied that pipe to every transport of the app, and not only to the HTTP routes. `RESTAPIEntityController` applies `UpdatableValidationPipe` with `@UsePipes`, and an HTTP controller that doesn't extend it must add `@UsePipes(UpdatableValidationPipe)` itself to keep validating its DTOs.
  - `HTTPAPIModule` sets the extended query parser of Express when the module initializes, and applies the new `HTTPQueryMiddleware` before the body parsers, which makes `req.query` writable, so that the writes of the access control interceptor stay. The module also provides the new `HTTPClientErrorListener`, which answers the client errors of the HTTP server, for example with a 431 for headers that are too large. Before, `NodeCApp` in `@node-c/core` did all of this for every network app.
  - BREAKING: The package depends on Express 5 instead of Express 4. `@nestjs/platform-express` already ran Express 5, so only the body parsers that `HTTPAPIModule` applies change. They leave `req.body` undefined for a request without a body that they parse, instead of setting it to `{}`.
- `packages/api-rest`
  - BREAKING: Removed `RESTAPIEntityControllerWithoutDto`. Its routes, `checkMethod` and `getPrivateOptions` moved into `RESTAPIEntityController`, which is now the only controller class of the package. Each route checks that its method is enabled before it validates the input, so a disabled route returns 404 even for an invalid body or query.
  - BREAKING: The routes of `RESTAPIEntityController` take the body or the query, and then the request (`@Req() req`). They pass the private options that the new protected `getPrivateOptions(req)` builds to the domain service: the `requestId` of pino-http, the `userId` of `req.locals`, and the `source`, which is `system` for the requests with an API key and `user` for the rest. A subclass that overrides a route passes `req` on to `super`.
  - The default routes of `RESTAPIEntityController` pass their extra arguments on without the `args || []` fallback.
  - The `findOne` route spreads the optional `filters` of the query directly into the filters with the `id`, without defaulting them to `{}` first.
  - `RESTAPIEntityController` applies `UpdatableValidationPipe` with `@UsePipes`, and its subclasses inherit it, so the parameters of their routes that have DTO types are validated and whitelisted as before.
  - BREAKING: The DTOs, `DefaultDtos`, the body and options types, `UpdatableValidationPipe` and the DTO transformers moved to `@node-c/api-common`, and `@node-c/api-rest` exports only the controllers.
  - BREAKING: The controllers extend `APIEntityBase` of `@node-c/api-common`. `checkRoute`, `inUseDefaultRoutes` and `allDefaultRoutes` are now `checkMethod`, `inUseDefaultMethods` and `allDefaultMethods`, and `allDefaultMethods` no longer lists `count`. Removed the protected `refreshDefaultRoutes`, because nothing called it with new routes. The constructor of `APIEntityBase` stores the enabled methods. The protected `processNestedValidations` and the `validationPipe` property moved to `APIEntityBase`.
  - BREAKING: Removed `DefaultDomainEntityService`. The `EntityDomainService` type parameter of `RESTAPIEntityController` extends `DomainEntityService` directly.
- `packages/domain-iam`
  - BREAKING: `IAMAuthenticationService` is abstract, and its `complete`, `getUserAuthenticationConfig` and `initiate` methods are abstract, instead of throwing a "not implemented" error.
  - BREAKING: `IAMMFAService` is abstract, with abstract `complete` and `initiate` methods.
  - BREAKING: `IAMUsersService` is abstract, with an abstract `getUserWithPermissionsData` method.
  - BREAKING: `IAMAuthenticationPassthroughConsumerService` is abstract, with an abstract `refreshExternalAccessToken` method, instead of a method that throws a "not implemented" error.
  - `IAMAuthenticationService.getPayloadsFromExternalTokens` checks the signature of the access token with the service's `nodeC.providerJwtAccessSecret`, and the signature of the id token with its `nodeC.providerJwtIdSecret`. A token whose secret isn't set is only decoded, as before.
  - BREAKING: `IAMTokenManagerService` signs and verifies id tokens with the module's `jwtIdSecret`, instead of `jwtAccessSecret`.
  - BREAKING: `IAMAuthenticationService.getPayloadsFromExternalTokens` throws an error for an invalid id token too, instead of returning it without a payload.
  - Fixed `IAMAuthenticationService.verifyToken` with a `secret`, which failed with "jwt.verify is not a function", since the namespace import of `jsonwebtoken` has no `verify` in ESM.
  - BREAKING: `TokenManagerCreateData` requires `type`, and the `options` of `IAMTokenManagerService.verifyAccessToken` are required.
  - Added `IAMAuthenticationManagerService.getAuthorizedUser`, which returns the user of a verified token's content (or an error code), with the user lookup that `HTTPAuthorizationMiddleware` did.
  - Fixed the renewal of access tokens in `IAMTokenManagerService.verifyAccessToken`, which put the content of the id token, with the user and its permissions, into the new access token. Each renewal made the access token bigger, until the response headers went over the limits of the clients. The new access token gets only the content of the old access token.
  - Added the static `IAMAuthorizationService.filterOutputData`, which applies the output rules of a set of permissions to a copy of the data. `processOutputData` and `matchInputValues` take any object.
  - Fixed the token store check of `checkAccessTokenExistenceLocally`, which found any stored access token of the user, instead of the token of the request. `IAMTokenManagerService` now finds the exact access token of the request in the user's stored access tokens, and the exact refresh token of a renewal in the user's stored refresh tokens. A revoked or replaced token is refused, on any instance of the app.
  - BREAKING: The protected `IAMTokenManagerService.checkAccessTokenExistsLocally` is replaced by `checkTokenExistsLocally`, which checks a token of a given type. Subclasses that override the old method override the new one.
  - BREAKING: Removed the protected `IAMTokenManagerService.decodeAccessToken`. Its code is now part of `verifyAccessToken`, its only caller.
  - BREAKING: `IAMAuthorizationService.checkAccess` no longer takes the `logger` option, which only commented-out code used. Pass the access control options without it.
  - `IAMTokenManagerService.create` decides with its `purgeOnContentChangeTokenTypes` lookup map which token types delete the user's stored tokens when their content changes, instead of comparing the type with `TokenType.Id`.
  - BREAKING: `TokenEntity` has an optional `createdAt` date, which the data module sets when it stores a token, so the token entities need a creation date column named `createdAt`, such as an `isCreationDate` column in Redis. Fixed the lookup of the user's last stored id token, which sorted the tokens by a `created` field that no token had, and then took the last item of the descending order. It now takes the newest id token by its `createdAt` date. Before, it depended on the order of the stored tokens.
  - BREAKING: The protected methods of `IAMTokenManagerService` (`checkTokenExistsLocally`, `getSignSettings`, `mergeIdTokenContent`, `prepareTokenRenewal`, `renewTokens` and `verifyRefreshTokenForRenewal`) and of `IAMAuthenticationManagerService` (`getAccessTokenExpiry`, `getRefreshTokenExpiry` and `issueLocalTokens`) no longer take the module config as an argument. Each of them reads it from the service's config provider. `IAMTokenManagerService.create` uses the module's `purgeOldFromData` when its options don't set it.
  - BREAKING: The protected methods of `IAMAuthenticationManagerService` no longer take the authentication service as an argument. `runAuthenticationSteps` takes only the options, and the options of `executeStep` (`IAMAuthenticationManagerExecuteStepOptions`, which is no longer generic) have no `authService`. `decodeStepResultTokens` and `resolveUserFromExternalTokens` take the `authType` in their data, instead of `authService`. Each of them gets the authentication service from the new protected `getAuthService(authType)` method, which throws an error when the module has no authentication service of that type. `buildStepInputOptions` no longer takes `defaultUserIdentifierField`, and reads it from the module config.
  - BREAKING: Removed the protected `getUserFilterLogSuffix` and `getUserSecretFields` methods of `IAMAuthenticationManagerService`. Their code is now part of `executeStep` and `issueLocalTokens`.
  - Added the `purgeOldFromData` option to the IAM domain module config. It is `true` when it isn't set, which keeps the earlier behavior: a login or a renewal deletes the user's other stored tokens of each issued type, so a user can have only one session at a time. With `purgeOldFromData: false`, a user can be logged in on several devices at once. Two logins of a user in the same second sign the same token, so `IAMTokenManagerService.create` saves a token with `onConflict: DataSaveOnConflict.Update`, and the second login updates the stored token instead of failing. `IAMAuthorizationService.authorizeBearer` no longer forces `purgeStoreOnRenew`.
  - With `purgeOldFromData: false`, a renewal deletes only the access token, the refresh token and the id token that it replaces, so each refresh token works for one renewal. The id token is deleted after the new one is created, because the creation compares the content of the two. A new id token deletes the user's other id tokens only when its content differs from the user's last stored id token, without its `accessToken` field. Before, every login and renewal deleted them. The user's data is read from the last stored id token. BREAKING: the tokens domain service of an IAM module must enable `find`, which reads the user's stored id tokens.
  - Fixed the renewal of access tokens, which put the old refresh token into the new access token. The next renewal with the new refresh token failed, because the refresh token didn't match the one in the access token. The renewal now issues the refresh token first and puts it into the new access token, as the login does. The refresh token no longer contains the access token.
  - `IAMAuthenticationOAuth2Service` implements `refreshExternalAccessToken`. It sends a `refresh_token` grant to the `accessTokenGrantUrl` of the auth service, and returns the provider's new access and refresh tokens, or an error when the grant fails. The grant types come from the new `IAMAuthenticationOAuth2GrantType` enum.
  - When the renewal of an external access token fails, `IAMTokenManagerService` deletes the access token and the refresh token from the token store before it throws, because both carry external tokens that the provider no longer accepts.
  - Fixed the renewal of an expired external access token, which went ahead even when the internal refresh token was invalid, expired or missing from the token store. The renewal now stops with the error of the refresh token check.
  - BREAKING: The protected `IAMTokenManagerService.verify` takes only the token and the secret. `verifyAccessToken` verifies the external token itself, when `processExternalTokensOnVerify` is set for its auth service, and `TokenManagerVerifyResult` no longer has `externalTokenData`.
  - Removed the `complete` and `initiate` overrides of `IAMAuthenticationPassthroughConsumerService`, which only called the base class.
- `packages/domain-iam-okta`
  - `IAMAuthenticationOktaService` inherits `refreshExternalAccessToken` from `IAMAuthenticationOAuth2Service`, so the Okta tokens are renewed with Okta's refresh token. Before, the method threw a "not implemented" error.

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
